# Seguridad de FinanceW

[Enviar un informe privado en GitHub](https://github.com/uv3doble/FinanceW/security/advisories/new)

Indica la versión de FinanceW y Android, el comportamiento observado y los pasos para reproducirlo con **datos ficticios**. Evita publicar detalles de seguridad en los issues. Nunca adjuntes credenciales, enlaces de autorización, códigos QR, bases de datos, copias financieras ni conversaciones personales.

## Límites de protección

- El PIN y la biometría restringen el acceso a la interfaz. Los registros y el historial local están en SQLite sin cifrado adicional de la base de datos. Protege también el dispositivo.
- Las copias financieras se cifran con la contraseña elegida. El desarrollador no conserva una clave de recuperación.
- Conectar ChatGPT es opcional. Revisa los documentos que envías, el permiso de acceso en cada chat y cada cambio propuesto.
- Compila desde una revisión que hayas verificado. No hay APK oficial en este repositorio.

Lee la [política de privacidad](PRIVACY.md) y las [comprobaciones de desarrollo](docs/DEVELOPMENT.md).

## Reporting a security issue

Use [GitHub private reporting](https://github.com/uv3doble/FinanceW/security/advisories/new). Include the affected version and reproduction steps with synthetic data. Keep personal information, backups, QR codes, chats and credentials out of the report.
