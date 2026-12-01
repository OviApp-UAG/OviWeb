# OviWeb

Portal de asociación de OviApp. Base inicial con **React 19, TypeScript 7 y Vite 8**, generada con la plantilla oficial react-ts.

## Qué incluye

- Portal en español, adaptable a móvil y escritorio, con consultas institucionales acotadas a la asociación activa.
- TypeScript estricto y revisión estática con Oxlint, incluidos por la plantilla.
- Configuración pública de API y proxy de desarrollo hacia OviAPI.
- Dependencias fijadas en package-lock.json para instalación reproducible.

El portal consume los contratos existentes de OviAPI para registro, inicio de sesión WEB, verificación de contactos, perfil y edición del nombre, reautenticación, cierre de sesión y cierre en todos los dispositivos. Consulta ranchos autorizados, animales, inventario por fecha y genealogía; permite aceptar o rechazar invitaciones recibidas con control de versión e idempotencia.

Para la demo se mantiene el registro y puede omitirse la verificación de celular/correo
configurando `CONTACT_VERIFICATION_REQUIRED=false` **en OviAPI**. La web consulta
`contact_verification_required` en `/auth/me/`: cuando es `false`, entra al portal sin
mostrar el formulario de códigos ni el enlace para verificar contactos. Los contactos no
se presentan como verificados. La pantalla de registro conduce al inicio de sesión y los
permisos siguen definidos por las membresías reales; una cuenta nueva no obtiene ranchos
automáticamente. No requiere variables Vite nuevas. Desplegar ambos proyectos antes de
activar el modo; una API anterior sin ese campo conserva el flujo estricto en la web.

Ranchos afiliados y Solicitudes usan la asociación activa seleccionada entre las membresías de `/auth/me/`. La primera pantalla consulta los ranchos compartidos por esa asociación. En Solicitudes se pueden consultar las altas y bajas de afiliación y, con los permisos correspondientes, aprobar o rechazar altas y confirmar bajas. Puedes cambiar de asociación cuando tienes más de una membresía institucional. Inventario conserva la consulta de los ranchos autorizados para la cuenta.

Las pestañas Correcciones y Posibles duplicados usan la misma asociación activa. Los revisores autorizados pueden resolver correcciones de parto y consolidaciones de animales o comparar dos capturas de parto y resolver si corresponden al mismo registro. Las resoluciones requieren un motivo y se validan con la versión revisada y la afiliación vigente en OviAPI.

El resumen, las bandejas de afiliación y capturas de parto, el Archivo institucional, el Equipo y el Historial usan datos de la asociación activa. El archivo se abre desde una baja aprobada o por folio de afiliación. OviAPI comprueba asignaciones, permisos y condiciones de cada operación. Reportes y datos incluye indicadores, inventario y expedientes de animales, consultas financieras, exportación por partes y simulación de importaciones XLSX.

El portal distingue las consultas institucionales de los flujos que requieren un vínculo directo con el rancho. Ese vínculo permite, según sus concesiones, gestionar ranchos propios, tramitar afiliaciones, resolver capturas sincronizadas, gestionar finanzas o trabajar con fórmulas, ingredientes y perfiles nutricionales. La importación XLSX solo se ofrece en ranchos con `data.import`. Mi cuenta incluye solicitudes personales de privacidad e invitaciones recibidas de rancho o asociación.

Para solicitar una afiliación, configura `VITE_AFFILIATION_TERMS_VERSION` con el valor vigente de `AFFILIATION_TERMS_VERSION` en OviAPI y `VITE_AFFILIATION_TERMS_URL` con la URL HTTPS del documento publicado. La entrega de códigos de verificación requiere un proveedor configurado en OviAPI.

La consulta offline, recuperación de cuenta, cambio de contraseña/contactos y MFA aún requieren contratos de API. Los roles y las asignaciones de cada cuenta determinan qué consultas y acciones se ofrecen.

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
| VITE_CSRF_BOOTSTRAP_URL | /api/csrf/ | Ruta del mismo origen que establece la cookie CSRF |
| VITE_PRIVACY_NOTICE_VERSION | — | Versión vigente configurada en OviAPI |
| VITE_PRIVACY_NOTICE_URL | — | URL HTTPS del aviso publicado en entornos compartidos |

El proxy permite consultar OviAPI durante el desarrollo. Con [OviAPI](https://github.com/OviApp-UAG/OviAPI) iniciado, http://127.0.0.1:5173/api/health/ devuelve el estado de la API. Para entrar a las consultas se requiere una cuenta con contacto verificado y los permisos correspondientes. Una cuenta sin contacto verificado permanece en la pantalla de verificación.

Para probar el registro en local, inicia OviAPI con PostgreSQL migrado y `PRIVACY_NOTICE_VERSION=dev-provisional-0`. En desarrollo con proxy local, OviWeb usa esa versión por defecto. Abre http://127.0.0.1:5173/#acceso/registro y usa datos ficticios en una base de desarrollo. Una respuesta 201 muestra el identificador de la cuenta creada.

El sitio de pruebas `https://oviweb.onrender.com` muestra el aviso v0.1 antes de registrar cuentas ficticias. Usa la API cloud del entorno de pruebas, cuya configuración de registro debe tener `PRIVACY_NOTICE_VERSION=0.1`.

Los valores VITE_* son públicos y pueden quedar incorporados al JavaScript del navegador: no coloques contraseñas, tokens privados ni claves de AWS en ellos. Reinicia Vite tras cambiar .env. Referencia: [variables de entorno de Vite](https://vite.dev/guide/env-and-mode).

El proxy de Vite solo existe durante desarrollo. El acceso WEB requiere que portal y API se presenten bajo **el mismo origen HTTPS**, con `/api` dirigido a OviAPI. Una URL de API en otro dominio no es suficiente para la cookie WEB `SameSite=Lax`; el cliente rechaza ese destino antes de enviar credenciales. El alojamiento estático actual necesita ese enrutamiento antes de habilitar login en un entorno compartido.

En desarrollo, `/api/csrf/` se dirige al GET existente `/admin/login/` de Django únicamente para obtener la cookie `csrftoken`; no autentica al administrador. En despliegue debe existir una ruta equivalente (o configurar `VITE_CSRF_BOOTSTRAP_URL` a una ruta del mismo origen que establezca esa cookie). No desactives CSRF ni conviertas la sesión de producto en una sesión administrativa. Conserva `Set-Cookie`, `Authorization` y `X-CSRFToken` en el proxy y configura `CSRF_TRUSTED_ORIGINS` para el origen público. `npm run preview` no incluye estos proxies.

El access token vive solo en memoria; el refresh lo administra OviAPI en una cookie HttpOnly. El almacenamiento local contiene únicamente el UUID del dispositivo y la fecha de actividad confirmada, sin credenciales ni datos del negocio. Las renovaciones se serializan entre pestañas mediante Web Locks; se requiere un navegador moderno en un contexto seguro (localhost o HTTPS). Una renovación de resultado incierto bloquea la sesión y requiere identificación, sin repetir el refresh consumido. La actividad de teclado/puntero confirmada por el servidor mantiene la sesión; consultas y renovaciones en segundo plano no posponen el bloqueo de 30 minutos. El bloqueo conserva formularios montados, oculta el contenido y vuelve a consultar sus datos después de reautenticar.

## Comprobaciones y build

```powershell
npm test
npm run lint
npm run build
npm run preview
```

lint revisa el código y build comprueba TypeScript y genera dist. preview permite revisar el build localmente; no sustituye un servidor de producción. `npm test` verifica el cliente de sesión, concurrencia, respuestas tardías, conflictos, actividad e inactividad con Node (sin dependencias adicionales).

`npm run test:integration` prueba el cliente contra Vite, Django y PostgreSQL reales. Es optativo y **modifica datos**: úsalo exclusivamente con una base local temporal, migrada, y una cuenta sintética `@example.invalid`, con un rancho cuyo nombre contenga `QA`, al menos un animal y una invitación pendiente a otro rancho. La cuenta debe tener permisos de consulta y edición de su perfil. Configura `OVI_WEB_TEST_IDENTIFIER` y `OVI_WEB_TEST_PASSWORD` solo en el proceso de prueba; `OVI_WEB_TEST_ORIGIN` usa `http://127.0.0.1:5173` por defecto y rechaza hosts externos. La prueba restaura el nombre y acepta la invitación, por lo que cada repetición necesita otra invitación pendiente. No usa la base de desarrollo habitual ni crea fixtures automáticamente.

## Estructura

```text
src/api/                   Cliente HTTP, sesión WEB y consultas protegidas
src/pages/Connected/       Ranchos, inventario, genealogía y acciones de cuenta
tests/                     Pruebas de sesión e integración HTTP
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
