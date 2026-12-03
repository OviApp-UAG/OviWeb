# OviWeb

Portal de asociación de OviApp. Base inicial con **React 19, TypeScript 7 y Vite 8**, generada con la plantilla oficial react-ts.

## Qué incluye

- Portal en español, adaptable a móvil y escritorio, con consultas institucionales acotadas a la asociación activa.
- TypeScript estricto y revisión estática con Oxlint, incluidos por la plantilla.
- Configuración pública de API y proxy de desarrollo hacia OviAPI.
- Dependencias fijadas en package-lock.json para instalación reproducible.

El portal consume los contratos existentes de OviAPI para registro, inicio de sesión WEB, verificación de contactos, perfil y edición del nombre, reautenticación, cierre de sesión y cierre en todos los dispositivos. Una persona que aún no tiene vínculo institucional puede aceptar o rechazar una invitación de asociación desde Mi cuenta. El portal de operación requiere un vínculo institucional activo.

La demo usa `CONTACT_VERIFICATION_REQUIRED=true` en OviAPI. Se mantiene el registro con contactos sintéticos y códigos enviados por el transporte local de desarrollo. Para aceptar una invitación se requiere verificar el teléfono destinatario. Una cuenta sin vínculo institucional se incorpora desde Mi cuenta → Invitaciones recibidas.

En una base exclusiva de demo habilitada en OviAPI, **Mi cuenta → Perfil → Verificar correo** aparece en las cuentas con un correo sin verificar. Un clic guarda la verificación en OviAPI y recarga el perfil. Si el entorno también habilita la verificación de teléfono de demo, **Mi cuenta → Invitaciones recibidas → Verifica tu teléfono** verifica el número declarado y actualiza la bandeja de invitaciones. [Configuración de OviAPI](../OviAPI/README.md)

El enlace temporal del QR de la demostración tiene el formato `https://<portal>/#demo=<código>`. OviWeb retira el fragmento de la URL al abrirlo y canjea el código con OviAPI. Un navegador con una sesión activa conserva esa sesión. [Configuración del acceso de demo en OviAPI](../OviAPI/README.md)

Ranchos afiliados y Solicitudes usan la asociación activa seleccionada entre las membresías de `/auth/me/`. El expediente muestra únicamente los datos compartidos devueltos para esa asociación. En Solicitudes se pueden consultar las altas y bajas de afiliación y, con los permisos correspondientes, aprobar o rechazar altas y confirmar bajas.

Las pestañas Correcciones, Partos y Posibles duplicados usan la asociación activa. Las resoluciones autorizadas requieren motivo y se validan con la versión revisada y la afiliación vigente en OviAPI. Si la lectura institucional carece de la evidencia o del registro comparable que exige la revisión, la interfaz muestra la limitación.

El resumen, las bandejas de afiliación y capturas de parto, el Archivo institucional, el Equipo y el Historial usan datos de la asociación activa. El archivo se abre desde una baja aprobada o mediante una referencia de afiliación autorizada. Reportes y datos incluye indicadores, consultas financieras y descarga de exportaciones existentes por referencia, sujetos a los permisos de la asociación y del expediente.

La creación y administración de ranchos, las solicitudes del productor, las decisiones del propietario sobre sincronización y las operaciones de finanzas y nutrición del rancho corresponden a OviMobile. OviWeb gestiona la relación institucional con productores afiliados. La importación XLSX queda pendiente de definir para perfiles institucionales.

La entrega de códigos de verificación requiere un proveedor configurado en OviAPI. La lista de invitaciones de la cuenta combina ranchos y asociaciones en la API. OviWeb presenta únicamente las de asociación, por lo que puede haber páginas sin invitaciones institucionales.

La demo reserva la pantalla de seguridad para sesiones. Recuperación, MFA y cambios de credenciales o contactos quedan fuera de su navegación. Cuando la API exige segundo factor, se detiene el acceso antes de conceder sesión. La consulta sin conexión cuenta con un cliente de transporte. Su activación requiere un ámbito institucional verificable, almacenamiento protegido y revocación de copias.

El inventario, las fichas, los nacimientos confirmados, la genealogía, el historial de afiliación y la evidencia requieren consultas que mantengan el ámbito institucional. Siguen pendientes la bandeja consolidada con asignación y tiempos, la actividad agregada y la preparación de exportaciones institucionales. Consulta la [matriz de trazabilidad](docs/TRAZABILIDAD_OVIWEB.md) para ver la cobertura, permisos, estado de OviAPI y discrepancias por ruta.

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

Para probar el registro en local, inicia OviAPI con PostgreSQL migrado y `PRIVACY_NOTICE_VERSION=dev-provisional-0`. En desarrollo con proxy local, OviWeb usa esa versión por defecto. Abre http://127.0.0.1:5173/#acceso/registro y usa datos ficticios en una base de desarrollo. Una respuesta 201 confirma el registro y permite continuar al inicio de sesión.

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

`npm run test:integration` comprueba Vite, Django y PostgreSQL reales. El ensayo **modifica datos** y exige `OVI_WEB_TEST_CONFIRM_DISPOSABLE=1`. Prepáralo solo con una base temporal en loopback, cuentas sintéticas verificadas y una carga nueva de `seed_portal_demo`. Usa `OVI_WEB_TEST_IDENTIFIER` y `OVI_WEB_TEST_PASSWORD` en el proceso de prueba. Proporciona `OVI_WEB_TEST_INVITEE_IDENTIFIER` y `OVI_WEB_TEST_INVITEE_PASSWORD` para cubrir la incorporación de una cuenta sin asociación. `OVI_WEB_TEST_ORIGIN` usa `http://127.0.0.1:5173` y rechaza hosts externos. La prueba resuelve las solicitudes de alta y baja de la semilla, consume una invitación y revoca el vínculo de prueba. Repetirla requiere un conjunto fresco de datos sintéticos. [Configuración y semilla de OviAPI](../OviAPI/docs/CONSOLIDACION_TESTING.md)

## Estructura

```text
src/api/                   Cliente HTTP, sesión WEB y consultas protegidas
src/pages/Connected/       Acciones de cuenta y componentes de consulta compartidos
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
