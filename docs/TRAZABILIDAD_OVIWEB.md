# Trazabilidad de OviWeb para asociaciones

## Auditoría de congelación para la presentación

**Resultado:** congelado para la presentación local. La revisión independiente y las pruebas reales de los recorridos acordados no dejaron P0 ni P1 abiertos. Las limitaciones externas documentadas se mantienen fuera del recorrido validado.

El candidato local usa OviWeb `testing` sobre `143ac7d2f0ed75f02acb9624fd8287bb5482446f` y OviAPI `20a4eb544c83316ec69f5f9fb1cb3fcffd401f61`. La auditoría de escrituras usó una base sintética separada y el proxy local `5174`. La cuenta de presentación quedó intacta. Se comprobó que inicia sesión en `5173` y conserva dos asociaciones, un alta, una baja y una corrección de parto pendientes.

**P1 corregido.** El formulario de corrección de parto ocultaba el caso de la semilla porque solo comparaba fechas. Ahora coteja la hora registrada en el historial institucional con la propuesta. El formulario solo se habilita al comprobar el rancho, el parto, su versión vigente y la hora con zona. La comparación pendiente conserva el bloqueo cuando falta un original o evidencia autorizada. Mantener el trámite en espera cuando el historial no proyecta esa versión es un límite fuera del caso comprobado.

- `npm test` pasó **47 de 47**. Lint, TypeScript, build y `git diff --check` pasaron.
- `npm run test:integration` pasó **8 escenarios**, 9 pruebas contando el contenedor, sin omisiones. Validó sesión y reautenticación, datos de resumen, directorio y búsqueda, indicadores y caja, lectura de la hora auditada, alta y baja con archivo, resolución de parto, equipo, aceptación de invitación, permisos de perfil, asignación, revocación y denegaciones por ámbito o doble rol.
- Chromium headless abrió el acceso a 360, 768 y 1366 px sin desbordamiento global y comprobó resumen, expediente e indicadores reales en escritorio. Confirmó la aprobación de corrección de parto, el alta y la baja desde sus formularios, y el envío y la aceptación de una invitación institucional desde dos cuentas. Los estados confirmados y el directorio reflejaron las escrituras al navegar sin recargar manualmente.
- El integrante técnico aceptado apareció activo con el rancho asignado en Equipo. El portal le denegó la administración de Equipo. En OviAPI, Equipo y directorio devolvieron 403 para ese técnico sin acreditación profesional. La asignación no concede las facultades que dependen de acreditación.

El build de congelación produjo `dist/assets/index-CyS99DQq.js`, SHA-256 `8465bbc211d97aac9e7bf99eaa1f7b43193fd1e91f60efef34d4f78f78e8073b`. Los 33 issues se cotejaron nuevamente con el alcance y la matriz. Los seis cerrados en GitHub siguen siendo #1, #3, #4, #6, #8 y #30. No se proponen nuevos cierres con los criterios originales aún pendientes.

En esta auditoría solo se editaron `src/pages/Requests/ConnectedCorrections.tsx`, `src/pages/Requests/correctionRequests.ts`, `tests/api.integration.ts`, `tests/institutionalReviews.test.ts` y este informe. La revisión independiente examinó autorización, cambio de contexto y contratos de las operaciones. Se coordinó por separado la prueba visual y la preparación de los datos sintéticos. No se hicieron commits, pushes ni despliegues.

## Corte de la demostración

OviWeb partió de `143ac7d2f0ed75f02acb9624fd8287bb5482446f` en `testing`. Se descargó `origin/testing` y se comprobó una divergencia de **0/0**. El trabajo local previo se conservó. No hubo commits remotos nuevos que integrar ni conflictos de merge.

El backend de referencia es el consolidado `20a4eb544c83316ec69f5f9fb1cb3fcffd401f61` de `testing`, sucesor de `65d0eb7`. Al comenzar la auditoría, esos cambios estaban en el árbol local de OviAPI. El servidor de ensayo arrancó desde ese mismo árbol, con las migraciones aplicadas en la base aislada. La cobertura del backend registra 168 de 175 operaciones con manejador para sus dos clientes. Esas cifras no representan integración institucional desde OviWeb. [Consolidación](../../OviAPI/docs/CONSOLIDACION_TESTING.md) · [Cobertura](../../OviAPI/docs/COBERTURA_CONTRATOS_TESTING.md)

Se revisaron primero el acceso por contraseña, OTP de contactos, protección de rutas y contexto de asociación. Después se contrastaron las bandejas, los permisos de equipo y los reportes. Los reportes disponibles desde el expediente usan la ruta que incluye la asociación y el rancho. Las búsquedas, filtros y permisos sensibles se verifican en OviAPI. La recuperación, el segundo factor y los cambios de contacto o contraseña quedan fuera de la navegación del demo. Si la API exige MFA, el portal conserva el bloqueo del acceso.

## Auditoría de issues

Se consultaron los [33 issues de OviWeb](https://github.com/OviApp-UAG/OviWeb/issues). GitHub muestra cerrados #1, #3, #4, #6, #8 y #30. La columna de cierre evalúa el alcance de esta entrega y los criterios originales por separado del estado remoto.

| Issue | Aplicación y criterio comprobado o pendiente | Cierre |
|---|---|---|
| #1 · WEB-001 | Portal React, navegación y estados de carga/error. | Implementado. La comprobación de interfaz se registra abajo |
| #2 · WEB-002 | Pruebas del portal, seguridad, accesibilidad y diseño adaptable. | Parcial. El alcance amplio de regresión y accesibilidad requiere validaciones adicionales |
| #3 · OPS-003 | Origen HTTPS, cookies y proxy del ambiente de presentación. | Fuera del entorno local. No se verificó el despliegue |
| #4 · WEB-003 | Registro, sesión, verificación, bloqueo y salida. | Implementado. Cobertura real detallada abajo |
| #5 · WEB-004 | MFA, recuperación y cambios de credenciales y contacto. | Fuera del demo |
| #6 · WEB-006 | Altas de ranchos y administración de dueños. | Fuera de OviWeb |
| #7 · WEB-008 | Personal e invitaciones de rancho. | Fuera de OviWeb |
| #8 · WEB-005 | Asociación activa, directorio compartido y separación de rancho propio. | Implementado en el directorio. Continúa pendiente el detalle vivo por secciones |
| #9 · WEB-025 | Registro de cobros y gastos del rancho. | Fuera de OviWeb |
| #10 · WEB-007 | Integrantes, asignación, invitación y revocación institucional. | Parcial. Falta contrato de recorte de permisos individuales |
| #11 · WEB-009 | Altas, bajas, decisiones y archivo. | Parcial. Fecha de plazo y disposición por trámite requieren proyección institucional |
| #12 · WEB-010 | Inventario, nacimientos y ficha de animal, corte y calidad. | Bloqueado por ámbito institucional en las lecturas del rancho |
| #13 · WEB-012 | Genealogía limitada a la afiliación y campos autorizados. | Bloqueada por ámbito institucional |
| #14 · WEB-015 | Versiones comparables, evidencia privada y expiración de enlaces. | Parcial. Falta resolución de evidencia en el ámbito institucional |
| #15 · WEB-016 | Descarga autorizada con cobertura, tamaño y corte. | Fuera del recorrido. Transporte preparado |
| #16 · WEB-019 | Cartilla y evaluaciones profesionales acreditadas. | Bloqueadas en Web por ámbito institucional y vínculo profesional |
| #17 · WEB-021 | Gestión de ingredientes, análisis y precios de rancho. | Fuera de OviWeb |
| #18 · WEB-026 | Reparto y cierre financiero de rancho. | Operación fuera de OviWeb. Consulta financiera acotada disponible |
| #19 · WEB-028 | Carga XLSX y errores por unidad. | Fuera del demo institucional |
| #20 · WEB-013 | Bandeja, asignación, tiempos y escalamiento. | Parcial. Faltan SLA, detalle institucional y asignación |
| #21 · WEB-017 | Protección y revocación de copia offline. | Fuera del recorrido. Falta almacenamiento protegido |
| #22 · WEB-022 | Preparación y comparación de fórmulas del rancho. | Fuera del demo institucional |
| #23 · WEB-011 | Rectificación, revisión de evidencia y trazabilidad. | Parcial. Falta lectura institucional de expedientes de identificación |
| #24 · WEB-018 | Reanudar y recuperar copias offline. | Fuera del recorrido. Falta restauración protegida |
| #25 · WEB-020 | Configuración de destete como operación de rancho. | Fuera del demo institucional |
| #26 · WEB-024 | Indicadores reales, calidad, cobertura y corte. | Consulta implementada. Inventario agregado y actividad institucional siguen pendientes |
| #27 · WEB-023 | Validación nutricional profesional. | Fuera del demo institucional |
| #28 · WEB-014 | Resolver solicitudes con versión, motivo y evidencia. | Parcial. La evidencia, la comparación y los permisos varían por tipo |
| #29 · WEB-027 | Confirmación de traslados por dueño. | Fuera de OviWeb |
| #30 · WEB-031 | Historial por rancho y campos compartidos. | Implementado por rancho. La agregación institucional carece de contrato |
| #31 · WEB-029 | Generar, consultar y descargar una exportación con corte autorizado. | Parcial. Descarga por referencia existente. Falta generar y listar institucionalmente |
| #32 · WEB-030 | Oferta comercial de productor. | Fuera del recorrido de OviWeb |
| #33 · WEB-032 | Privacidad, folio, seguimiento y responsable. | Implementación técnica parcial. G-03 sigue pendiente |

La revisión no propone cambiar a Done ningún issue abierto. Las comprobaciones del recorrido de demostración cubren el subconjunto descrito en la matriz. Los criterios originales pendientes figuran en la columna de cierre.

## Fuentes y alcance

La fuente normativa es OviDocs: [SRS](../../OviDocs/requerimientos/REQUERIMIENTOS.md), [reglas de negocio](../../OviDocs/requerimientos/REGLAS_DE_NEGOCIO.md), [aceptación A-01 a A-30](../../OviDocs/requerimientos/ACEPTACION.md), [DOC-002 y ADR-001 a ADR-008](../../OviDocs/arquitectura/CONTRATOS_API.md) y [DOC-003](../../OviDocs/arquitectura/MODELO_DE_DATOS.md). El [índice de diagramas](../../OviDocs/diagramas/README.md) relaciona roles, estados, secuencias y datos. El [levantamiento F-10](../../OviDocs/fuentes/DEFINICION_PRODUCTO_2026-11-15.md) conserva las definiciones de origen. El [backlog WEB](https://github.com/OviApp-UAG/OviWeb/issues) aporta criterios de entrega. La disponibilidad indicada abajo se cotejó con las rutas, vistas y proyecciones del checkout local de OviAPI en `testing`.

RF-02 y tickets como WEB-006, WEB-008, WEB-025, WEB-028 y WEB-030 incluyen supuestos de operación de rancho en Web. El alcance indicado para esta entrega reserva esa operación al productor en OviMobile. OviWeb requiere una membresía institucional para acceder a sus módulos. La afiliación vigente permite solo el expediente compartido y asignado. La baja retira el acceso vivo según la transición del servidor. El archivo histórico tiene un permiso propio. La acreditación veterinaria y la delegación del dueño se comprueban en OviAPI.

Las minutas de levantamiento describen un acceso institucional amplio y el libro de proyección contiene supuestos de ejemplo. En esta entrega se aplican las restricciones de compartición y las definiciones de indicadores del SRS vigente. Las fuentes originales y el cotejo de la hoja F-11 quedan en OviDocs.

## Matriz de contratos

Todas las rutas son relativas a `/api/v1/`. `S` representa `associations/{association_id}`, `R` representa `ranches/{ranch_id}`, `A` representa `R/animals/{animal_id}` y `SR` representa `S/R`. Los IDs de esta tabla son referencias de trazabilidad y remiten a la sección normativa o al ticket. Una ruta marcada como **Montada** existe en el código revisado, sin comprobación de disponibilidad en un entorno en ejecución. **Sin ámbito** indica que la API no recibe el contexto de asociación requerido. En esos casos el servidor puede elegir un vínculo directo del usuario. La aplicación no debe intentar usarlo en el portal institucional.

- **I**: integración de interfaz y servicio.
- **P**: integración parcial o transporte sin flujo activo.
- **B**: bloqueo externo de alcance, esquema o recurso. La columna de observaciones indica la dependencia.
- **N**: pendiente de OviWeb. **E**: excluida del demo; se conserva el trabajo previo.
- **A**: lectura estática. **C**: prueba controlada de contrato. **V**: recorrido HTTP comprobado con el cliente de OviWeb contra OviAPI consolidada y PostgreSQL aislados.

La matriz incluye 100 filas de trazabilidad. Hay 43 conectadas, 9 parciales, 41 bloqueadas por una dependencia externa y 7 excluidas de la demostración. Las 41 incluyen operaciones secundarias condicionadas y contratos sin ámbito institucional explícito. La disponibilidad estructural de una ruta y el cierre de sus recorridos desde OviWeb se verifican por separado. El ensayo autenticado alcanzó 24 contratos en vivo, incluidos algunos con funcionalidad parcial.

| Referencia | Método y ruta | Pantalla y cliente | Entrada → respuesta | Acceso | Web | API local | Comprobación y discrepancias | Demo |
|---|---|---|---|---|---|---|---|---|
| §1.6.3 registro | POST `auth/register/` | Acceso / RegistrationForm | Alta y consentimiento → usuario | Pública | I | Montada | A · Aviso y versión dependen de la configuración | Sí |
| §1.6.3 login | POST `auth/login/` | Acceso / SessionClient | Identificador, contraseña, canal WEB y dispositivo → sesión o desafío | Pública, CSRF | I | Montada para contraseña | C · 202 MFA preparado · V | Sí |
| §1.6.3 renovación | POST `auth/refresh/` | Acceso / SessionClient | Cookie HttpOnly y CSRF → sesión renovada | Sesión WEB | I | Montada | C · Rotación y coordinación entre pestañas · V | Sí |
| §1.6.3 cierre | POST `auth/logout/` | Sidebar / SessionClient | Sesión → 204 | Sesión WEB | I | Montada | C · V | Sí |
| §1.6.3 cierre global | POST `auth/logout-all/` | Cuenta / SessionClient | Sin cuerpo → 204 | Reautenticación reciente | I | Montada | C · V | Sí |
| §1.6.3 identidad | GET `auth/me/` | Sesión / SessionClient | Sin filtros → OwnUser y Membership | Cuenta | I | Montada | C · OviAPI omite versión de perfil y entrega concesiones de vínculo. La autorización definitiva se evalúa por acción · V | Sí |
| §1.6.3 editar cuenta | PATCH `auth/me/` | Cuenta / AccountActions | Nombre y versión → usuario actualizado | Titular | I | Montada | A · V | Sí |
| §1.6.3 reautenticación | POST `auth/reauthenticate/` | Cuenta y bloqueo / SessionClient | Contraseña y TOTP opcional → ventana de autenticación | Titular | I | Contraseña montada | C · Segundo factor pendiente · V | Sí |
| §1.6.3 teléfono | POST `auth/phone-verifications/` | Acceso / VerificationForm | Teléfono → desafío | Titular en verificación | I | Montada | A · Entrega depende del proveedor | Sí |
| §1.6.3 correo | POST `auth/email-verifications/` | Acceso / VerificationForm | Correo → desafío | Titular en verificación | I | Montada | A · Entrega depende del proveedor | Sí |
| §1.6.3 confirmar | POST `auth/verifications/{challenge_id}/confirm/` | Acceso y cuenta / VerificationForm y SessionClient | Código → confirmación y relectura de perfil | Titular del desafío | I | Montada para contactos iniciales | A · Cambio de contacto depende del nuevo desafío | Sí |
| §1.6.3 enrolar MFA | POST `auth/mfa/enrollments/` | Cuenta / conservado fuera del recorrido | Sin cuerpo → preparación restringida | Identidad comprobada | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 confirmar MFA | POST `auth/mfa/enrollments/{id}/confirm/` | Cuenta / conservado fuera del recorrido | Código → confirmación y códigos de recuperación de una sola vista | Titular del enrolamiento | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 verificar MFA | POST `auth/mfa/verify/` | Cuenta / conservado fuera del recorrido | Desafío y código → sesión 200 | Desafío de login | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 recuperar | POST `auth/recovery-requests/` | Cuenta / conservado fuera del recorrido | Identificador → 202 genérico | Pública, CSRF | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 restablecer | POST `auth/recovery-requests/{id}/complete/` | Cuenta / conservado fuera del recorrido | Código, nueva contraseña y código de recuperación opcional → confirmación | Titular del desafío | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 cambiar contacto | POST `auth/contact-changes/` | Cuenta / conservado fuera del recorrido | Tipo y nuevo contacto → desafío 202 | Reautenticación y MFA aplicable | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 cambiar contraseña | POST `auth/password-changes/` | Cuenta / conservado fuera del recorrido | Contraseña actual y nueva → 200; requiere iniciar sesión | Reautenticación y MFA aplicable | E | Pospuesta | Funciones avanzadas de cuenta excluidas en el cierre del demo | Excluida |
| §1.6.3 catálogos | GET `catalogs/` | Partos y duplicados / useAnimalCatalog | Tipo y versión opcionales → códigos, etiquetas y versión | Cuenta | I | Montada | A · La vista devuelve raza y color activos. La revisión presenta sus etiquetas | Sí |
| §1.6.3 perfiles | GET `permission-profiles/` | Equipo / ConnectedTeam | Sin filtros → límites versionados | Cuenta | I | Montada | A · Límites de perfil, no equivalen a permisos vigentes · V | Sí |
| ADR-004 actividad | POST `auth/activity/` | Ciclo de sesión / SessionClient | Actividad → confirmación | Sesión WEB | I | Montada | C · Extensión de OviAPI · V | Sí |
| §1.6.4 recibidas | GET `invitations/` | Cuenta / AccountActions | Estado y paginación → invitaciones propias | Destinatario | I | Montada | A · OviWeb muestra solo asociación; la API mezcla ambos ámbitos por página · V | Sí |
| §1.6.4 aceptar | POST `invitations/{id}/accept/` | Cuenta / AccountActions | Operación y versión → invitación y membresía | Destinatario verificado | I | Montada | A · Relee auth/me · V | Sí |
| §1.6.4 rechazar | POST `invitations/{id}/reject/` | Cuenta / AccountActions | Operación, versión y motivo opcional → invitación | Destinatario verificado | I | Montada | A | Sí |
| §1.6.4 directorio compartido | GET `S/ranches/` | Ranchos, Resumen, Equipo, Reportes e Historial / useResource | Nombre, estado y página → expediente compartido | `affiliation.read_shared`, asignación | I | Montada | A · OviAPI valida orden pero fija fecha de alta · V | Sí |
| §1.6.4 miembros | GET `S/members/` | Equipo / ConnectedTeam | Perfil, estado y página → integrantes | Administrador con `vinculo.read` | I | Montada | A · V | Sí |
| §1.6.4 invitar | POST `S/member-invitations/` | Equipo / TeamOperation | Teléfono, perfil, ranchos y operación → invitación y acuse | Administrador con gestión | I | Montada | A · El servidor fija la intersección perfil–emisor · V | Sí |
| WEB-007 enviadas | GET `S/member-invitations/` | Equipo / ConnectedTeam | Página → invitaciones del emisor | Administrador con gestión | I | Montada | A · El filtro por emisor es parte del alcance de la implementación | Sí |
| WEB-007 cancelar | POST `S/member-invitations/{id}/cancel/` | Equipo / TeamOperation | Operación, versión, motivo → invitación y acuse | Emisor autorizado | I | Montada | A | Sí |
| WEB-007 reenviar | POST `S/member-invitations/{id}/resend/` | Equipo / TeamOperation | Operación y versión → invitación y acuse | Emisor autorizado | I | Montada | A · Renueva el trámite interno | Sí |
| §1.6.4 asignaciones | PATCH `S/members/{id}/assignments/` | Equipo / TeamOperation | Ranchos, motivo y versión → vínculo y acuse | Administrador con gestión | I | Montada | A · V | Sí |
| §1.6.4 revocación | POST `S/members/{id}/revoke/` | Equipo / TeamOperation | Operación, versión y motivo → vínculo y acuse | Administrador con gestión | I | Montada | A · V | Sí |
| WEB-007 permisos individuales | Método/ruta institucional por definir | Equipo | Subconjunto del perfil → vínculo o invitación | Administrador dentro de su límite | B | Sin contrato | A · POST de invitación y PATCH de asignaciones no aceptan permissions | Bloqueada |
| §1.6.4 historial de afiliación | GET `R/affiliations/` | Expediente | Estado → afiliaciones históricas | Consulta del ámbito | B | Sin ámbito | A · Un doble vínculo permite recibir afiliaciones de otras asociaciones | Bloqueada |
| §1.6.4 bandeja afiliación | GET `S/affiliation-requests/` | Solicitudes, Afiliaciones, expediente, Resumen / useResource y findRequest | Estado, rancho y página → Solicitud | Revisor asignado con `affiliation.resolve` | I | Montada | C · Sin GET de detalle, orden efectivo ni fecha límite de baja en fila · V | Sí |
| §1.6.4 resolución alta | POST `S/affiliation-requests/{id}/resolve/` | Solicitudes / ConnectedRequestDetail | Decisión, motivo, operación y versión → solicitud, afiliación y acuse | Revisor asignado | I | Montada | C · V | Sí |
| §1.6.4 confirmación baja | POST `S/affiliation-requests/{id}/confirm-withdrawal/` | Solicitudes / ConnectedRequestDetail | Motivo, operación y versión → solicitud, afiliación y acuse | Revisor asignado | I | Montada | C · Falta disposición o remisión auditada por trámite · V | Sí |
| §1.6.4 archivo | GET `S/archives/{affiliation_id}/` | Archivo / ConnectedInstitutionalArchive | Afiliación → corte congelado y campos permitidos | `affiliation.read_frozen_archive` | I | Montada | A · Identidad provista por baja finalizada o referencia existente · V | Sí |
| WEB-013 bandeja consolidada | Método/ruta por definir | Solicitudes | Tipo, responsable, antigüedad y atención → cola paginada | Revisor asignado | B | Sin contrato | A · Las listas de cada módulo no permiten reconstruir SLA, asignación ni escalamiento | Bloqueada |
| §1.6.5 animales | GET `R/animals/` | Expediente / inventario | Filtros, corte y página → Animal | `animal.read` y expediente | B | Sin ámbito | A | Bloqueada |
| §1.6.5 ficha | GET `A/` | Expediente / ficha | Sin filtros → Animal | Consulta de ficha | B | Sin ámbito | A | Bloqueada |
| §1.6.5 identificadores | GET `A/identifiers/` | Expediente / identificación | Tipo, estado → identificadores e historia | Consulta de identificación | B | Sin ámbito | A | Bloqueada |
| §1.6.5 rectificación | POST `R/identifier-requests/{id}/resolve/` | Solicitudes / rectificaciones | Decisión y motivo → solicitud e identificador | Revisor competente | B | Sin ámbito institucional | A · Falta lectura de la solicitud y evidencia del registro revisado | Bloqueada |
| §1.6.5 genealogía | GET `A/genealogy/` | Expediente / genealogía | Sin filtros → nodos y vínculos permitidos | Consulta de ficha | B | Sin ámbito | A | Bloqueada |
| §1.6.5 historia animal | GET `A/history/` | Expediente / ficha | Tipo y fechas → eventos permitidos | Consulta de ficha | B | Sin ámbito | A | Bloqueada |
| §1.6.5 inventario | GET `R/inventory/` | Expediente / inventario | Filtros y corte → conteos reconciliados | `animal.read` y expediente | B | Sin ámbito | A | Bloqueada |
| §1.6.5 corrales | GET `R/corrals/` | Expediente autorizado | Estado → corrales | Consulta de ubicación | B | Sin ámbito | A | Bloqueada |
| §1.6.6 reproducción | GET `R/breeding-events/` | Expediente autorizado | Madre y fechas → empadres | Consulta reproductiva | B | Sin ámbito | A · Nuevo manejador por rancho; no recibe asociación | Bloqueada |
| §1.6.6 gestaciones | GET `A/pregnancies/` | Expediente autorizado | Estado → diagnósticos y gestaciones | Consulta reproductiva | B | Sin ámbito en la ruta de rancho | A | Bloqueada |
| §1.6.6 nacimientos | GET `R/births/` | Expediente / nacimientos | Madre, fechas y estado → partos | Consulta reproductiva | B | Sin ámbito | A · Lectura montada en la consolidación; birth_rows y birth_visibility autorizan por rancho | Bloqueada |
| §1.6.6 detalle nacimiento | GET `R/births/{id}/` | Expediente / nacimientos | Sin filtros → parto y versiones | Consulta del evento y campos | B | Sin ámbito | A · Lectura montada en la consolidación; birth_rows y birth_visibility autorizan por rancho | Bloqueada |
| §1.6.6 correcciones | GET `S/correction-requests/` | Solicitudes y Resumen / ConnectedCorrections | Estado, rancho, tipo → correcciones de nacimiento, unificación, corrección y anulación de muerte | Administrador o técnico asignado, `correction.resolve` | P | Montada | C · Los cuatro tipos pueden consultarse. Para defunciones falta el original comparable y el acceso a evidencia · V | Sí |
| §1.6.6 comparación | GET `R/correction-requests/{id}/` | Correcciones / detalle | Sin filtros → original y propuesta | Revisor autorizado | B | Sin ámbito | A · La lista institucional aún no garantiza la comparación completa | Bloqueada |
| §1.6.6 resolver corrección | POST `SR/correction-requests/{id}/resolve/` | Correcciones / ReviewResolutionForm | Decisión, motivo y versiones → resultado y acuse | Revisor distinto del solicitante | P | Variante institucional montada | C · Depende de comparación y evidencia suficientes · V | Sí |
| API-025 partos en revisión | GET `S/birth-reviews/` | Solicitudes y Resumen / ConnectedBirthReviews | Página → revisiones de captura | Revisor institucional | I | Montada | A · Incluye capturas en revisión; no equivale al listado de partos confirmados | Sí |
| API-025 resolver parto | POST `SR/birth-reviews/{id}/resolve/` | Partos / ReviewResolutionForm | Decisión, motivo, operación y versión → decisión y acuse | Revisor distinto del capturista | P | Variante institucional montada | A · Depende de evidencia | Sí |
| §1.6.6 duplicados | GET `S/duplicate-reviews/` | Solicitudes y Resumen / DuplicateReviews | Estado y página → capturas sospechosas | Revisor institucional | I | Variante institucional montada | C | Sí |
| §1.6.6 resolver duplicado | POST `SR/duplicate-reviews/{id}/resolve/` | Duplicados / ReviewResolutionForm | Decisión, motivo y versiones → resolución versionada | Revisor competente | P | Variante institucional montada | C · La ruta actual no devuelve acuse. Depende de evidencia | Sí |
| §1.6.7 pesos | GET `A/weights/` | Ficha autorizada | Hito y fechas → mediciones | Consulta de mediciones | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.7 tratamientos | GET `A/treatments/` | Ficha autorizada | Producto y fechas → eventos | Permiso clínico vigente | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.7 lotes clínicos | GET `R/treatment-batches/{id}/` | Ficha autorizada | Sin filtros → lote y resultados | Permiso clínico vigente | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.7 aptitud, lectura | GET `A/reproductive-evaluations/` | Ficha autorizada | Fechas → evaluaciones | Permiso profesional vigente | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.7 aptitud, validación | POST `A/reproductive-evaluations/` | Ficha autorizada | Evaluación y referencias → valoración | Veterinario acreditado con vínculo del dueño | B | Sin contexto institucional | A · El checkout de API incluye trabajo local de API-036 | P2 · Condicionada |
| §1.6.7 destete, configuración | GET `R/weaning-settings/` | Expediente autorizado | Sin filtros → vigencia y referencia | Consulta de configuración | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.7 destete, consulta | GET `R/weanings/` | Expediente autorizado | Animal y fechas → eventos | Consulta de destetes | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.8 ingredientes | GET `R/ingredients/` | Nutrición autorizada | Nombre y estado → ingredientes | Permiso nutricional y compartición | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.8 perfiles nutricionales | GET `R/nutrition-profiles/` | Nutrición autorizada | Categoría y estado → perfiles | Permiso nutricional y compartición | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.8 fórmulas | GET `R/formulas/` | Nutrición autorizada | Nombre, estado y perfil → fórmulas | Permiso nutricional y compartición | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.8 detalle de fórmula | GET `R/formulas/{id}/` | Nutrición autorizada | Versión → fórmula y evaluación | Permiso nutricional y compartición | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.8 validación nutricional | POST `R/formulas/{id}/validate/` | Nutrición autorizada | Versiones y motivo → validación | Veterinario acreditado con vínculo del dueño | B | Sin contexto institucional | A | P2 · Condicionada |
| §1.6.8 dietas | GET `A/diet-assignments/` | Ficha autorizada | Fechas y estado → dietas | Permiso nutricional y compartición | B | Sin ámbito | A · Checkout incluye trabajo local de API-042 | P2 · Condicionada |
| §1.6.9 muertes | GET `A/deaths/` | Expediente autorizado | Sin filtros → eventos | Consulta histórica | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.9 traslados | GET `R/transfers/` | Historial autorizado | Sentido y estado → movimientos | Permiso de movimientos | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.9 detalle traslado | GET `R/transfers/{id}/` | Historial autorizado | Sin filtros → propuesta permitida | Parte autorizada | B | Sin ámbito | A | P2 · Condicionada |
| §1.6.9 resolver corrección movimiento | POST `R/movement-corrections/{id}/resolve/` | Solicitudes autorizadas | Decisión, motivo y versiones → resultado | Revisor competente | B | Sin flujo institucional completo | A · Falta lectura y contexto institucional | P2 · Condicionada |
| §1.6.10 asientos | GET `SR/financial-entries/` | Reportes / FinancialRecords | Tipo, estado, fechas, orden y página → Asiento | `finance.view` y datos compartidos | I | Variante institucional montada | A | Sí |
| API-044 detalle financiero | GET `SR/financial-entries/{id}/` | Reportes / FinancialRecords | Sin filtros → Asiento | `finance.view` y datos compartidos | I | Montada | A · Contraparte nullable; el detalle presenta su nombre | Sí |
| §1.6.10 periodos | GET `SR/financial-periods/` | Reportes / FinancialRecords | Mes y página → Periodo | `finance.view` | I | Variante institucional montada | A | Sí |
| §1.6.10 indicadores | GET `SR/indicators/` | Reportes y expediente afiliado / RanchIndicators | Periodo, corte y cohorte → Indicador | `animal.read`; datos adicionales según sección | I | Variante institucional montada | A · El servidor entrega fórmula, numerador, denominador y cobertura · V | Sí |
| §1.6.10 inventario agregado | GET `R/reports/inventory/` | Reportes pot. | Filtros y corte → conteos | Consulta de inventario | B | Sin ámbito | A | Bloqueada |
| §1.6.10 caja | GET `SR/reports/cash/` | Reportes / RanchReports | Rango → Cobros, pagos, compromisos y saldo | `finance.view` | I | Variante institucional montada | A · V | Sí |
| §1.6.10 presupuesto de alimento | GET `R/reports/feed-budget/` | Reportes autorizados | Fórmula, versión, animales y fechas → presupuesto | Nutrición y costos autorizados | B | Sin ámbito | A | Bloqueada |
| §1.6.11 lectura ofertas | GET `offers/` | Oferta para audiencia institucional, pendiente definición | Asociación y filtros → Oferta | Audiencia autorizada | B | Montada para audiencia por vínculo de rancho | A · La membresía institucional sola no habilita audiencia en la API actual | Fuera de la audiencia Web |
| §1.6.11 detalle oferta | GET `offers/{id}/` | Oferta para audiencia institucional, pendiente definición | Sin filtros → Oferta con contacto consentido | Audiencia autorizada | B | Montada para audiencia por vínculo de rancho | A | Fuera de la audiencia Web |
| §1.6.12 preparar exportación | POST `R/exports/` | Exportaciones institucionales | Secciones, corte y opcionales → manifiesto | Exportación autorizada por sección | B | Sin ámbito | A · Falta preparar o listar por asociación | Bloqueada |
| §1.6.12 manifiesto | GET `SR/exports/{id}/` | Exportaciones / RanchExports | Referencia → manifiesto con partes | `export.read_allowed` y autoría autorizada | I | Variante institucional montada | A | Solo por referencia existente |
| §1.6.12 autorizar descarga | POST `SR/exports/{id}/download/` | Exportaciones / RanchExports | Parte → enlace temporal | Permiso vigente para la parte | I | Variante institucional montada | A | Solo por referencia existente |
| API-053 parte de exportación | GET URL temporal de `SR/exports/{id}/download/` | Exportaciones / RanchExports y requestBlob | Enlace temporal → XLSX o JSON | Permiso vigente para la parte | I | Montada | A · Se valida tipo, tamaño y SHA-256 | Solo por referencia existente |
| §1.6.12 metadatos evidencia | GET `files/{file_id}/` | Solicitudes y expedientes | Sin filtros → Archivo | Permiso en registro asociado | B | Sin ámbito institucional | A | Bloqueada |
| §1.6.12 descarga evidencia | POST `files/{file_id}/download/` | Solicitudes y expedientes | Sin cuerpo → acceso temporal | Permiso en registro asociado | B | Sin ámbito institucional | A · API no proyecta varios archivos previos a la admisión | Bloqueada |
| §1.6.12 auditoría | GET `SR/audit-events/` | Historial / ConnectedInstitutionalHistory | Rancho, recurso, fechas y página → eventos | Expediente y campos compartidos | I | Variante institucional montada | A · No hay agregado de toda la asociación | Sí |
| WEB-024 actividad agregada | Método/ruta por definir | Resumen | Corte y página → actividad institucional | Vínculo y campos autorizados | B | Sin contrato | A · El Resumen enlaza a auditoría por rancho | Bloqueada |
| §1.6.13 autorización offline | POST `sync/authorization/` | Consulta sin conexión / offlineDownloads | Dispositivo, ranchos y secciones → autorización | Dispositivo de sesión y ámbito vigente | P | Sin ámbito institucional explícito | C · Transporte preparado. El cuerpo no selecciona la asociación y no se activa una copia desde OviWeb | P2 · Aplazada |
| §1.6.13 preparar offline | POST `offline/downloads/` | Consulta sin conexión / offlineDownloads | Operación, autorización, dispositivo, selección → manifiesto | Permiso actual por ámbito | P | Montada, sin selección de asociación | C · Transporte aislado de la interfaz | P2 · Aplazada |
| §1.6.13 manifiesto offline | GET `offline/downloads/{download_id}/` | Consulta sin conexión / offlineDownloads | Identidad de copia → manifiesto | Autor, dispositivo y permiso actual | P | Montada, sin selección de asociación | C · Transporte aislado de la interfaz | P2 · Aplazada |
| §1.6.13 parte offline | GET `offline/downloads/{download_id}/parts/{part_number}/` | Consulta sin conexión / offlineDownloads | Identidad y parte → JSON binario | Autor, dispositivo y permiso actual | P | Montada, sin selección de asociación | C · Valida integridad antes de interpretar | P2 · Aplazada |
| §1.6.13 confirmar offline | POST `offline/downloads/{download_id}/confirm/` | Consulta sin conexión / offlineDownloads | ID de operación → manifiesto confirmado | Autor y dispositivo | P | Montada, sin selección de asociación | C · Persistencia, revocación y activación Web pendientes | P2 · Aplazada |
| API-057 registrar privacidad | POST `privacy-requests/?scope=own` | Cuenta / ConnectedPrivacy | Tipo, motivo y operación → solicitud y folio | Titular reautenticado | I | Montada | A · DOC-007 mantiene contacto y aviso institucional pendientes | P2 · Condicionada |
| API-057 consultar privacidad | GET `privacy-requests/?scope=own` | Cuenta / ConnectedPrivacy | Página → solicitudes propias | Titular | I | Montada | A | P2 · Condicionada |
| API-057 detalle privacidad | GET `privacy-requests/{id}/?scope=own` | Cuenta / ConnectedPrivacy | Referencia → resolución propia | Titular | I | Montada | A | P2 · Condicionada |

### Operaciones ajenas al portal de asociación

Se mantienen en el alcance del productor o del operador correspondiente: directorio de asociaciones para alta de productor, creación/edición de ranchos, vínculos e invitaciones de rancho, altas y bajas iniciadas por el dueño, altas/ediciones de animales, corrales, capturas de campo, cambios de registros protegidos por solicitud del productor, reservas de parto, importación XLSX hasta definir el perfil institucional, alertas personales y sus acuses de operación, escrituras financieras, publicación y gestión de ofertas, transferencias por dueños y entrega de capturas offline (`POST sync/operations/`). El acuse de una escritura institucional forma parte de la respuesta de la operación. El contrato general `GET sync/operations/{operation_id}/` es recuperable por el autor, cuya aplicación institucional necesita una política de recuperación por acción y exposición indirecta. Los catálogos operativos de productos sanitarios requieren el flujo sanitario que los consume.

## Dependencias externas vigentes

1. **Expediente vivo y evidencia.** La política prioriza vínculos directos si no recibe `institutional_association_id`. Los dos nuevos manejadores de nacimientos usan el ámbito de rancho y no reciben ese argumento. Lo mismo ocurre con inventario, ficha, genealogía y archivos. Para habilitarlos en OviWeb se requiere una consulta que mantenga explícitamente el ámbito institucional, con campos filtrados en el servidor. [Política](../../OviAPI/apps/accounts/access_policy.py) · [Lecturas de partos](../../OviAPI/apps/reproduction/birth_reads.py)
2. **Solicitudes.** Publicar detalle institucional por solicitud y versión, proyectar evidencias en su contexto y garantizar que sigan accesibles durante la revisión autorizada. Definir asignación, primera atención, antigüedad, fecha límite de cada baja y cierre o remisión de trámites. Las [rutas](../../OviAPI/apps/associations/urls.py) y [vistas actuales](../../OviAPI/apps/associations/views.py) no cubren esas lecturas y acciones.
3. **Equipo.** Definir un contrato institucional que permita retirar permisos dentro del perfil versionado y devuelva concesiones efectivas. [Entrada actual](../../OviAPI/apps/associations/member_inputs.py) y [reglas de invitación](../../OviAPI/apps/associations/members.py).
4. **Seguridad de cuenta posterior al demo.** MFA, enrolamiento, recuperación y cambios de credenciales/contacto quedan fuera del recorrido. [Rutas de cuenta](../../OviAPI/apps/accounts/urls.py).
5. **Datos y continuidad.** La API monta preparación, manifiesto, parte y confirmación offline. La selección de asociación en la autorización y la persistencia, bloqueo y purga de copias en Web quedan pendientes. La huella comprueba integridad de una parte. Preparar y listar exportaciones por asociación aún requiere un contrato institucional. [Rutas de reportes](../../OviAPI/apps/reports/urls.py) y [rutas de sincronización](../../OviAPI/apps/synchronization/urls.py).
6. **Privacidad.** Publicar aviso vigente y canal responsable conforme a DOC-007 y G-03. La versión de demostración tiene finalidad académica y usa cuentas sintéticas.

## Pantallas y diseño

Se revisaron Acceso, Mi cuenta (perfil, seguridad, invitaciones y privacidad), Resumen, Solicitudes (afiliación, correcciones, partos y duplicados), Ranchos afiliados, Archivo, Equipo (lista y acciones de miembros/invitaciones), Afiliaciones, Historial y Reportes (indicadores, caja, asientos, periodos y exportaciones). La interfaz usa los tokens de `global.css`, estilos por pantalla, módulos de estilos compartidos, `PortalForm`, `RanchTable`, `ResourceState`, `Pager` y el diálogo nativo de Equipo. Se renderizaron los recorridos principales en Chromium headless con la API local. Las escrituras de aceptación se ensayaron por HTTP.

## Estado por módulo

| Módulo | Estado de la entrega |
|---|---|
| Acceso, sesión y contexto | Implementados. Se probaron en vivo sesión, CSRF, expiración local, asociación activa y aislamiento institucional |
| Seguridad de cuenta | Cierre y reautenticación disponibles. Cambios de credenciales, MFA y recuperación excluidos del recorrido |
| Afiliaciones y archivo | Bandejas, resolución y expediente congelado conectados. Queda pendiente exponer el historial y la fecha límite de cada baja con ámbito institucional |
| Solicitudes de producción | Listas y resoluciones parciales. Evidencia, detalle comparable, asignación y seguimiento pendientes |
| Expediente institucional | Directorio y resumen compartidos conectados. Ficha, inventario, genealogía, sanidad y nacimientos pendientes de ámbito institucional |
| Equipo | Listas, filtros, invitaciones, asignaciones y revocación conectados. Falta contrato de recorte de permisos |
| Reportes, exportaciones e historial | Indicadores, finanzas, descarga por referencia y auditoría por rancho conectados. Preparación de exportaciones, agregados e inventario pendientes |
| Consulta sin conexión | Transporte con pruebas controladas. Falta activación y almacenamiento protegido |
| Privacidad | Solicitudes propias, folio y seguimiento conectados. Aviso y responsable pendientes de publicación institucional |

## Arranque y datos sintéticos

La instancia de ensayo enlaza PostgreSQL 17.6 a `127.0.0.1:56446`, OviAPI a `127.0.0.1:8006` y OviWeb a `127.0.0.1:5173`. Las credenciales del clúster de prueba quedan fuera del repositorio. El backend de ensayo requiere `CONTACT_VERIFICATION_REQUIRED=true`, entrega de verificación local y la versión de aviso de la base sintética. [Configuración y semilla del portal](../../OviAPI/docs/CONSOLIDACION_TESTING.md)

Con ese backend escuchando en loopback, desde OviWeb:

```powershell
$env:VITE_API_BASE_URL = '/api'
$env:VITE_API_PROXY_TARGET = 'http://127.0.0.1:8006'
$env:VITE_CSRF_BOOTSTRAP_URL = '/api/csrf/'
$env:VITE_PRIVACY_NOTICE_VERSION = 'aviso-demo-sintetico'
npm run dev
```

`seed_portal_demo` prepara DEMO Sierra y DEMO Valle, el rancho propio excluido del portal, varios ranchos compartidos, solicitudes de alta y baja, archivo, partos y correcciones. La integración consumió sus trámites en una cuenta de ensayo. Una segunda semilla de presentación permanece intacta. Se comprobó por el proxy WEB que su cuenta inicia sesión con el teléfono verificado y tiene las dos asociaciones, un alta y una baja pendientes. Sus variables locales `OVI_DEMO_PRESENTATION_PHONE` y `OVI_DEMO_PRESENTATION_PASSWORD` están en el runtime ignorado de OviWeb, bajo `tmp/oviapi-consolidacion-demo-20261202/runtime-env.ps1`.

## Validación

- `npm test` ejecutó 46 pruebas locales con 46 aprobadas. Incluye rutas, ámbito, seguridad de origen, sesiones, solicitudes y transporte offline.
- `npm run lint`, `npm run build` y `git diff --check` finalizaron correctamente. La compilación comprobó TypeScript y generó el build de producción.
- `npm run test:integration` aprobó 9 de 9, incluidos 8 escenarios, sin omisiones. Confirmó CSRF, cookie y restauración, indicadores y caja, afiliación y archivo, resolución de parto, invitación, asignación/revocación y aislamiento entre asociaciones y rancho propio. La prueba consumió tres trámites sintéticos. La cuenta invitada quedó sin vínculo al finalizar.
- Chromium headless inspeccionó el acceso a 360, 768 y 1366 px y las pantallas de resumen, ranchos, solicitudes, afiliaciones y equipo a 360 y 1366 px. Se abrieron detalle, modal e indicadores del expediente; también se verificaron la cuenta sin vínculo y el bloqueo de un enlace ajeno. No hubo desbordamiento global ni errores JavaScript en los recorridos revisados. Las tablas de móvil permiten desplazamiento horizontal. La aprobación en browser, las descargas de evidencia y las exportaciones quedaron fuera de este ensayo.

## Coordinación y cambios

Los agentes de exploración contrastaron la consolidación, los 33 issues y el entorno local. El agente desarrollador amplió y ejecutó la integración real. La inspección visual operó Chromium con perfil temporal. La revisión independiente detectó el aviso ausente de verificación de teléfono, el origen del registro, la versión de cálculo y las nuevas solicitudes de defunción. La coordinación integró las correcciones, verificó los resultados y mantuvo el trabajo en OviWeb.

Los cambios de aplicación de este cierre están en `src/api/sameOrigin.ts`, `src/api/browserSession.ts`, `src/app`, `src/pages/Access`, `src/pages/Account`, `src/pages/Connected/AccountActions.tsx`, `src/pages/AffiliatedRanches/ConnectedAffiliatedRanches.tsx`, `src/pages/InstitutionalData/RanchReports.tsx` y `src/pages/Requests`. Las comprobaciones se actualizaron en `tests/`. No se realizaron commits, pushes, despliegues ni cambios en los otros repositorios.
