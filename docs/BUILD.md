[Inicio](../README.md) · [Desarrollo](DEVELOPMENT.md)

# Compilar FinanceW para Android

Necesitas **Node.js 24**, npm y Git. FinanceW usa Expo SDK 58. Si trabajas en Windows, elige una ruta corta como `C:\src\FinanceW` para evitar límites de longitud en las herramientas de Android.

```sh
git clone https://github.com/uv3doble/FinanceW.git
cd FinanceW
npm ci
```

## Ejecutar en tu teléfono

1. Instala Android Studio y el SDK siguiendo la [guía de Expo para Android](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=physical&mode=development-build&buildEnv=local).
2. Conecta tu teléfono por USB, habilita la depuración y autoriza la computadora. También puedes iniciar un emulador.
3. Ejecuta `npm run android`. Expo genera el proyecto nativo y abre la app de desarrollo. Para volver a iniciar Metro usa `npm start`.

Para ejecutar una compilación local en modo release con el dispositivo conectado, usa `npx expo run:android --variant release`. Para actualizar tu instalación personal, conserva la misma clave de firma fuera del repositorio. Consulta las [herramientas de firma de Android](https://developer.android.com/studio/publish/app-signing) y la [licencia de uso personal](../LICENSE).

## Crear tu propio APK con Expo

La compilación en la nube es opcional. Este método requiere una cuenta de Expo y envía una copia del proyecto a sus servidores. Revisa los archivos locales antes de iniciar la compilación.

```sh
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build -p android --profile preview
```

Vincula un proyecto de tu cuenta y sigue las instrucciones de firma. Al terminar, abre el enlace de compilación en tu teléfono. El perfil `preview` de [eas.json](../eas.json) genera un APK autónomo. Consulta la [guía de APK de Expo](https://docs.expo.dev/build-reference/apk/).

## Vista previa con Expo Go

Ejecuta `npm start` y escanea el QR en la misma red. Expo Go permite explorar las pantallas y probar los registros. El inicio de sesión directo en el teléfono y el dictado nativo requieren una compilación Android.

En Expo Go puedes usar el conector de desarrollo opcional con `npm run conectar`. Sigue las indicaciones del asistente en una computadora de confianza y cierra el proceso al terminar. El conector solo escucha en la interfaz local. Mantén privados los códigos de vinculación y el QR.

## Pasar tus datos a FinanceW

El identificador de Android es `app.financew.personalfinance`. Una instalación con otro identificador, o Expo Go, tiene su propio almacenamiento.

1. Abre la instalación de origen y exporta una copia cifrada desde Ajustes. Guarda la contraseña.
2. En FinanceW abre Ajustes, elige Restaurar y selecciona el archivo. Las copias compatibles de versiones anteriores pueden tener extensión `.moneyw` o `.savia`.
3. Introduce la contraseña original, comprueba el resumen y confirma únicamente si quieres **reemplazar** los registros actuales. Comprueba tus saldos antes de retirar la instalación anterior.

Las copias nuevas usan `.financew`. No incluyen el PIN, la sesión del asistente ni el historial de chats.
