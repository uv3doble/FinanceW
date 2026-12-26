<p align="center">
  <a href="https://raw.githubusercontent.com/uv3doble/FinanceW/refs/heads/main/docs/media/FinanceW.mp4"><img src="docs/media/financew.webp" width="100%" alt="Recorrido por FinanceW en Android. Saldo disponible, gastos por categoría y avance de una meta de ahorro."></a>
</p>

<p align="center">
  <a href="https://raw.githubusercontent.com/uv3doble/FinanceW/refs/heads/main/docs/media/FinanceW.mp4"><strong>Descargar video con sonido (28 s · 1080p)</strong></a> &nbsp; · &nbsp;
  <a href="docs/BUILD.md"><strong>Compilar para Android</strong></a> &nbsp; · &nbsp;
  <a href="PRIVACY.md">Privacidad</a> &nbsp; · &nbsp;
  <a href="docs/README.en.md">English</a>
</p>

# FinanceW

¿Cuánto puedes gastar sin tocar el dinero de tu próximo viaje? FinanceW separa lo que tienes disponible de lo que ya apartaste para tus metas. Registra ingresos y gastos, organiza pagos recurrentes y consulta tus cuentas sin conexión.

**Android** &nbsp; · &nbsp; Español e inglés &nbsp; · &nbsp; DOP, USD y EUR &nbsp; · &nbsp; Seis temas de color

**[Gratis para uso personal](LICENSE)**. Puedes compilar y modificar FinanceW para ti. Se prohíben la venta, la reventa y cualquier otro uso comercial, incluso de versiones modificadas.

## Un mes en cuatro pantallas

<p align="center">
  <a href="docs/media/home.png"><img src="docs/media/home.png" width="24%" alt="Inicio con saldo total y disponible"></a>
  <a href="docs/media/donut.png"><img src="docs/media/donut.png" width="24%" alt="Gastos agrupados por categoría"></a>
  <a href="docs/media/agenda.png"><img src="docs/media/agenda.png" width="24%" alt="Agenda ordenada por fecha"></a>
  <a href="docs/media/trip.png"><img src="docs/media/trip.png" width="24%" alt="Viaje a Lisboa con el 72 % ahorrado"></a>
</p>

Las imágenes usan datos ficticios. Con $3,932 de saldo y $2,685 apartados, quedan **$1,247 disponibles**. Un aporte a una meta cambia esa distribución sin contar como un gasto.

| Pantalla | Qué puedes hacer |
| --- | --- |
| **Inicio** | Oculta los importes que prefieras y revisa tus últimos movimientos. |
| **Movimientos** | Elige un mes o dos fechas, compara categorías y consulta aportes y retiros. |
| **Agenda** | Ve qué vence primero. Al abrir o retomar la app se registran los movimientos vencidos. Puedes corregir una fecha concreta sin cambiar toda la serie. |
| **Metas** | Define un objetivo, registra aportes y sigue la evolución de tu ahorro. |

## Compila tu propia app

Este repositorio distribuye el código fuente. Para probarlo en un teléfono o emulador Android necesitas **Node.js 24**, npm y el entorno Android de desarrollo.

```sh
git clone https://github.com/uv3doble/FinanceW.git
cd FinanceW
npm ci
npm run android
```

La [guía de compilación](docs/BUILD.md) incluye los requisitos, la vista previa con Expo Go y cómo crear tu propio APK.

## Tus datos y el asistente

Los registros se guardan en el dispositivo. Puedes configurar PIN o biometría y exportar una copia cifrada con tu contraseña. Conserva la contraseña en un lugar seguro. El desarrollador no tiene una copia para recuperarla.

**ChatGPT es opcional.** Conecta tu propia cuenta compatible para dictar, adjuntar un documento o pedir una propuesta de cambios. Tú decides en cada chat si permites consultar tus finanzas. Revisa los importes antes de confirmar. Los mensajes y archivos que envíes se procesan en OpenAI.

[Política de privacidad](PRIVACY.md) · [Informar de un problema de seguridad](SECURITY.md) · [Guía del código](docs/DEVELOPMENT.md)

## Licencias

La [licencia de FinanceW](LICENSE) limita el uso a fines personales y no comerciales. Para compartir la app, envía el enlace a este repositorio. La redistribución del código o del APK requiere autorización, salvo las excepciones de la licencia.

Los componentes de terceros conservan sus licencias, entre ellas la [MIT de Expo](docs/licenses/Expo-MIT.txt) y la [SIL Open Font License de Outfit](assets/fonts/Outfit-OFL.txt).
