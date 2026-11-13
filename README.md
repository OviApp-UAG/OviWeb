# OviWeb

Interfaz web de **OviApp** para la asociación ganadera, dentro del proyecto académico de la UAG para gestionar información de ranchos ovinos.

## Estado actual

Repositorio en preparación. Actualmente contiene documentación inicial; todavía no incluye una aplicación React ejecutable, dependencias, pantallas ni pruebas automatizadas.

El portal está definido con **React + TypeScript + Vite** y consumirá la API REST centralizada en **Python + Django REST Framework** sobre **HTTPS**. Los mecanismos concretos de PWA, caché, actualización y operaciones sin conexión siguen por definir.

## Responsabilidades previstas

- Consultar la información de los ranchos afiliados a la asociación dentro de su ámbito autorizado.
- Facilitar la consulta de animales, genealogía y eventos incluidos en el alcance.
- Presentar las solicitudes de corrección de nacimientos y su evidencia.
- Apoyar la validación de correcciones de muerte conforme al protocolo que se defina.
- Mostrar indicadores y reportes con población, periodo y datos faltantes identificados.
- Ofrecer navegación y formularios comprensibles para los usuarios de la asociación.

La asociación tramita cambios mediante solicitudes; su acceso a los datos no implica autorización para editarlos libremente.

## Integración prevista

La web utilizará [OviAPI](https://github.com/OviApp-UAG/OviAPI) para autenticación centralizada, reglas de negocio y autorización **RBAC + permisos por rancho**. El ámbito de acceso depende del usuario, el rancho y la afiliación. La API gestiona los datos centrales en PostgreSQL y las imágenes en Amazon S3.

La consulta del productor desde computadora es una necesidad documentada; su interfaz concreta todavía debe definirse. El alojamiento del portal sigue pendiente. La API y PostgreSQL compartirán una instancia EC2 de AWS en contenedores separados; la web accederá a la API mediante HTTPS y no directamente a la base de datos.

## Alcance y decisiones pendientes

La demostración académica contempla nacimientos, fórmulas de dietas, estados de las borregas y KPIs. Aún falta distribuir los escenarios entre web y móvil y cerrar las funciones comprometidas.

Antes de implementar deben concretarse los permisos por operación, los flujos de solicitudes, los indicadores, los navegadores objetivo y el alcance offline de la web.

Consulta la guía y los requerimientos en [OviDocs](https://github.com/OviApp-UAG/OviDocs), que conserva las definiciones y preguntas del proyecto.

## Desarrollo y colaboración

Las instrucciones de instalación, configuración y ejecución se incorporarán cuando exista una implementación y se definan sus dependencias.

Trabaja en una rama para cada cambio y presenta un pull request con el requisito relacionado, el propósito y la validación realizada. En la demostración se utilizarán datos de prueba.

## Repositorios del proyecto

| Repositorio | Responsabilidad | Tecnología indicada |
| --- | --- | --- |
| [OviDocs](https://github.com/OviApp-UAG/OviDocs) | Contexto, requisitos, modelos y decisiones del proyecto | Markdown y fuentes documentales |
| [OviAPI](https://github.com/OviApp-UAG/OviAPI) | Reglas de negocio, permisos y acceso compartido a los datos | Python + Django REST Framework |
| [OviWeb](https://github.com/OviApp-UAG/OviWeb) | Interfaz web de la asociación ganadera | React + TypeScript + Vite |
| [OviMobile](https://github.com/OviApp-UAG/OviMobile) | Captura y consulta desde el dispositivo del productor o encargado | Flutter + Dart; SQLite local |
