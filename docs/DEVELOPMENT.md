[Inicio](../README.md) · [Compilación](BUILD.md)

# Guía del código

| Ruta | Responsabilidad |
| --- | --- |
| [src/app](../src/app) | Rutas y navegación con Expo Router. |
| [src/domain](../src/domain) | Movimientos, recurrencias, metas, informes y validación de copias. |
| [src/state](../src/state) | Almacenamiento local, bloqueo, idioma, temas y tutorial. |
| [src/components](../src/components) | Formularios, gráficos y elementos de interfaz. |
| [src/chat](../src/chat) | Sesiones, adjuntos, historial y propuestas del asistente. |
| [src/security](../src/security) | PIN y protección de copias de seguridad. |
| [modules/financew-auth](../modules/financew-auth) | Retorno de OAuth en Android y dictado. |
| [src/i18n](../src/i18n) | Traducciones y política de privacidad. |
| [tests](../tests) | Pruebas de dominio, permisos, copias e interacción. |

## Cómo se actualiza el saldo

Los importes se almacenan en unidades monetarias menores enteras. Las reglas generan movimientos por fecha local al abrir o retomar la app. Repetir la conciliación del mismo día conserva los registros existentes. Los aportes a metas modifican el saldo disponible y se muestran por separado.

El asistente prepara propuestas contra una versión concreta de los registros. La app valida los cambios en conjunto y comprueba que los registros sigan vigentes antes de aceptar una confirmación.

## Verificar cambios

Con Node.js 24 y las dependencias instaladas, ejecuta estas comprobaciones desde la raíz.

```sh
npm run typecheck
npm run lint
npm test
npm audit
npx expo export --platform android
```

Revisa también las dependencias nativas al actualizar el SDK. Los límites de versiones en `package.json` y en el módulo Android afectan a dependencias transitivas. Verifica la resolución de Gradle además del archivo de bloqueo de npm.

Algunas claves internas y el formato de respaldo conservan identificadores históricos por compatibilidad. Evita cambiarlos sin una migración probada. Las carpetas nativas de la raíz se generan con Expo y quedan fuera de Git.

Para aportar cambios, usa datos ficticios y revisa el diff, los metadatos y la identidad del commit. No incluyas archivos personales ni capturas con información real.
