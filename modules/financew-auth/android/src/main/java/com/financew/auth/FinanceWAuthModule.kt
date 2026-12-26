package com.financew.auth

import android.net.Uri
import android.os.SystemClock
import com.nimbusds.jose.JWSAlgorithm
import com.nimbusds.jose.crypto.ECDSAVerifier
import com.nimbusds.jose.crypto.RSASSAVerifier
import com.nimbusds.jose.jwk.ECKey
import com.nimbusds.jose.jwk.JWKSet
import com.nimbusds.jose.jwk.RSAKey
import com.nimbusds.jwt.SignedJWT
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.Date
import kotlin.concurrent.thread

class FinanceWAuthModule : Module() {
  private data class Attempt(val server: ServerSocket, val state: String)
  private var attempt: Attempt? = null

  override fun definition() = ModuleDefinition {
    Name("FinanceWAuth")

    Function("start") { state: String ->
      require(state.matches(Regex("[a-f0-9]{64}")))
      close()
      val server = ServerSocket(0, 4, InetAddress.getByName("127.0.0.1"))
      server.soTimeout = 1000
      attempt = Attempt(server, state)
      "http://127.0.0.1:${server.localPort}/auth/callback"
    }

    AsyncFunction("awaitCallback") { promise: Promise ->
      val current = attempt
      if (current == null) {
        promise.reject("ERR_AUTH", "No pending sign-in.", null)
      } else {
        thread(name = "financew-oauth-loopback", isDaemon = true) {
          try {
            val payload = receive(current)
            promise.resolve(payload)
          } catch (_: Exception) {
            promise.reject("ERR_AUTH_CALLBACK", "Sign-in was cancelled or expired.", null)
          } finally {
            current.server.close()
          }
        }
      }
    }

    Function("cancel") { close() }
    OnDestroy { close() }

    AsyncFunction("validateIdentity") { token: String, jwks: String, client: String, nonce: String ->
      val jwt = SignedJWT.parse(token)
      val keyId = jwt.header.keyID ?: error("Missing signing key")
      val key = JWKSet.parse(jwks).getKeyByKeyId(keyId)
      val verified = when {
        jwt.header.algorithm == JWSAlgorithm.RS256 && key is RSAKey -> jwt.verify(RSASSAVerifier(key))
        jwt.header.algorithm == JWSAlgorithm.ES256 && key is ECKey -> jwt.verify(ECDSAVerifier(key))
        else -> false
      }
      require(verified)
      val claims = jwt.jwtClaimsSet
      require(claims.issuer == "https://auth.openai.com" && client in claims.audience)
      require(claims.audience.size == 1 || claims.getStringClaim("azp") == client)
      require(claims.expirationTime?.after(Date()) == true)
      require(claims.notBeforeTime?.after(Date()) != true)
      require(claims.getStringClaim("nonce") == nonce && !claims.subject.isNullOrBlank())
      mapOf("subject" to claims.subject, "email" to (claims.getStringClaim("email") ?: "ChatGPT"))
    }
  }

  private fun close() {
    attempt?.server?.close()
    attempt = null
  }

  private fun receive(current: Attempt): Map<String, String> {
    val end = SystemClock.elapsedRealtime() + 5 * 60 * 1000
    while (!current.server.isClosed && SystemClock.elapsedRealtime() < end) {
      try {
        val socket = current.server.accept()
        socket.use { handle(it, current.state)?.let { callback -> return callback } }
      } catch (_: SocketTimeoutException) {
        // Check the deadline between connections.
      } catch (error: IOException) {
        if (current.server.isClosed) throw error
      }
    }
    error("No sign-in callback.")
  }

  private fun handle(socket: Socket, state: String): Map<String, String>? {
    socket.soTimeout = 1500
    val input = socket.getInputStream().buffered()
    val line = readLine(input)
    // Consume the small browser request before closing the TCP connection.
    for (header in 0 until 40) {
      if (readLine(input).isEmpty()) break
    }
    val target = line.split(' ', limit = 3).let { words ->
      words.getOrNull(1)?.takeIf { words.firstOrNull() == "GET" && it.startsWith("/auth/callback?") }
    }
    val uri = target?.let(Uri::parse)
    if (uri == null || uri.getQueryParameters("state") != listOf(state)) {
      respond(socket, "404 Not Found", "")
      return null
    }
    val code = uri.getQueryParameter("code")
    val client = uri.getQueryParameter("client_id")
    val denied = uri.getQueryParameter("error")
    if (code.isNullOrBlank() && denied.isNullOrBlank()) {
      respond(socket, "400 Bad Request", "")
      return null
    }
    // A browser can close the connection as soon as Android switches tasks.
    // The validated callback remains usable even if writing the HTML fails.
    try {
      respond(socket, "200 OK", """
        <!doctype html><html lang="es"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>FinanceW</title><style>
          body{background:#082e30;color:#fff;font:17px/1.5 system-ui;margin:0}
          main{margin:16vh auto;padding:28px;max-width:380px}
          h1{margin:0}p{color:#dcf9f0}a{display:block;padding:16px;text-align:center;
          background:#c3f960;color:#082e30;font-weight:700;border-radius:18px;text-decoration:none}
        </style><main><h1>FinanceW</h1>
        <p>Recibimos la respuesta de ChatGPT. Vuelve a la app para terminar la conexión.</p>
        <a href="financew:///">Volver a FinanceW</a>
        <p>También puedes abrir FinanceW desde las aplicaciones recientes.</p></main></html>
      """.trimIndent())
    } catch (_: IOException) {
      // The authorization response has already arrived.
    }
    return buildMap {
      if (code != null) put("code", code)
      if (client != null) put("client", client)
      if (denied != null) put("error", denied)
    }
  }

  private fun readLine(input: InputStream): String {
    val line = StringBuilder()
    repeat(8192) {
      val char = input.read()
      if (char == -1 || char == 10) return line.toString().trimEnd('\r')
      line.append(char.toChar())
    }
    return ""
  }

  private fun respond(socket: Socket, status: String, html: String) {
    val body = html.toByteArray(Charsets.UTF_8)
    val headers = "HTTP/1.1 $status\r\nContent-Type: text/html; charset=utf-8\r\n" +
      "Content-Length: ${body.size}\r\nConnection: close\r\nCache-Control: no-store\r\n" +
      "Referrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'\r\n\r\n"
    socket.getOutputStream().apply {
      write(headers.toByteArray(Charsets.US_ASCII))
      write(body)
      flush()
    }
  }
}
