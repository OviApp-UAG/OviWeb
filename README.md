# OviWeb

Portal de asociación de OviApp. Base inicial con **React 19, TypeScript 7 y Vite 8**, generada con la plantilla oficial react-ts.

## Qué incluye

- Portal en español, adaptable a móvil y escritorio, con estados vacíos para las pantallas de la asociación.
- TypeScript estricto y revisión estática con Oxlint, incluidos por la plantilla.
- Configuración pública de API y proxy de desarrollo hacia OviAPI.
- Dependencias fijadas en package-lock.json para instalación reproducible.

El registro de cuenta consume OviAPI. La carga de datos, las demás operaciones de escritura y el inicio de sesión quedan pendientes de integración. El alcance offline futuro será de consulta de datos descargados, conforme al SRS.

## Instalar y ejecutar

Necesitas Node.js 22.12 o posterior; el proyecto se verificó con Node 24.12 y npm 11. Desde la raíz del repositorio:

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Si ya tienes .env, conserva tus valores en lugar de sobrescribirlo. Abre http://127.0.0.1:5173. El servidor queda limitado al equipo local y utiliza ese puerto fijo para coincidir con la configuración de OviAPI.

## Configurar la API

| Variable | Valor local | Uso |
|---|---|---|
| VITE_API_BASE_URL | /api | Base pública disponible mediante src/config.ts |
| VITE_API_PROXY_TARGET | http://127.0.0.1:8000 | Destino del proxy /api del servidor de desarrollo |
| VITE_PRIVACY_NOTICE_VERSION | — | Versión vigente configurada en OviAPI |
| VITE_PRIVACY_NOTICE_URL | — | URL HTTPS del aviso publicado en entornos compartidos |

El proxy permite consultar OviAPI durante el desarrollo. Con [OviAPI](https://github.com/OviApp-UAG/OviAPI) iniciado, http://127.0.0.1:5173/api/health/ devuelve el estado de la API. Las pantallas se pueden recorrer sin iniciar el backend.

Para probar el registro en local, inicia OviAPI con PostgreSQL migrado y `PRIVACY_NOTICE_VERSION=dev-provisional-0`. En desarrollo con proxy local, OviWeb usa esa versión por defecto. Abre http://127.0.0.1:5173/#acceso/registro y usa datos ficticios en una base de desarrollo. Una respuesta 201 muestra el identificador de la cuenta creada.

El sitio de pruebas `https://oviweb.onrender.com` muestra el aviso v0.1 antes de registrar cuentas ficticias. Usa la API cloud del entorno de pruebas, cuya configuración de registro debe tener `PRIVACY_NOTICE_VERSION=0.1`.

Los valores VITE_* son públicos y pueden quedar incorporados al JavaScript del navegador: no coloques contraseñas, tokens privados ni claves de AWS en ellos. Reinicia Vite tras cambiar .env. Referencia: [variables de entorno de Vite](https://vite.dev/guide/env-and-mode).

El proxy solo existe durante desarrollo. Al publicar, configura una URL HTTPS para la API o una ruta /api en el servidor; el alojamiento de producción no está preparado en este scaffold.

## Comprobaciones y build

```powershell
npm run lint
npm run build
npm run preview
```

lint revisa el código y build comprueba TypeScript y genera dist. preview permite revisar el build localmente; no sustituye un servidor de producción. La base no incorpora todavía una suite de pruebas de negocio.

## Estructura

```text
src/app/                   Navegación y estructura general del portal
src/pages/Summary/         Pantalla Resumen
src/pages/Requests/        Lista de solicitudes
src/pages/RequestDetail/   Detalle de una solicitud
src/pages/AffiliatedRanches/      Directorio y expediente institucional
src/pages/AffiliationApplications/ Incorporaciones
src/pages/AffiliationWithdrawals/  Bajas de afiliación
src/components/            Componentes y estilos de interfaz compartidos
src/features/association/  Tipos y utilidades de la interfaz de asociación
src/styles/global.css      Variables de tema y estilos base
src/assets/                Recursos gráficos
src/config.ts              Dirección pública de la API
src/main.tsx               Entrada de React
```

Cada pantalla y componente mantiene su archivo `*.module.css` junto al código que lo usa.

## Colaboración

Los requisitos vigentes están en el [SRS de OviDocs](https://github.com/OviApp-UAG/OviDocs/blob/main/requerimientos/REQUERIMIENTOS.md). [OviMobile](https://github.com/OviApp-UAG/OviMobile) comparte los contratos de OviAPI; el portal no accede directamente a PostgreSQL o S3.

Trabaja en una rama por cambio, instala con npm ci y abre un PR hacia testing conforme al flujo del equipo. node_modules, dist y .env permanecen locales. Para modificar dependencias utiliza npm install y conserva package.json y package-lock.json juntos.
