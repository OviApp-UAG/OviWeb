# OviWeb

Interfaz web de **OviApp** para la asociación ganadera, dentro del proyecto académico de la UAG para gestionar información de ranchos ovinos.

## Estado actual

Repositorio en preparación. Actualmente contiene documentación inicial; todavía no incluye un proyecto Django ejecutable, dependencias, pantallas ni pruebas automatizadas.

**Django** es la tecnología indicada por el usuario. Se prevé comportamiento de **PWA**; los mecanismos de instalación, caché, actualización y operaciones sin conexión siguen por definir.

## Responsabilidades previstas

- Consultar la información de los ranchos afiliados a la asociación dentro de su ámbito autorizado.
- Facilitar la consulta de animales, genealogía y eventos incluidos en el alcance.
- Presentar las solicitudes de corrección de nacimientos y su evidencia.
- Apoyar la validación de correcciones de muerte conforme al protocolo que se defina.
- Mostrar indicadores y reportes con población, periodo y datos faltantes identificados.
- Ofrecer navegación y formularios comprensibles para los usuarios de la asociación.

La asociación tramita cambios mediante solicitudes; su acceso a los datos no implica autorización para editarlos libremente.

## Integración prevista

La web utilizará [OviAPI](https://github.com/OviApp-UAG/OviAPI) para compartir reglas de negocio y permisos con la aplicación móvil. El ámbito de acceso depende del usuario, el rancho y la afiliación.

La consulta del productor desde computadora es una necesidad documentada; su interfaz concreta todavía debe definirse. AWS es la nube indicada, con servicios y alojamiento pendientes de evaluación.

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
| [OviAPI](https://github.com/OviApp-UAG/OviAPI) | Reglas de negocio, permisos y acceso compartido a los datos | Por definir |
| [OviWeb](https://github.com/OviApp-UAG/OviWeb) | Interfaz web de la asociación ganadera | Django, con comportamiento de PWA previsto |
| [OviMobile](https://github.com/OviApp-UAG/OviMobile) | Captura y consulta desde el dispositivo del productor o encargado | Flutter |
