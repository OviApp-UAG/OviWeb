# OviWeb · Datos locales

La rama hardcodeado ejecuta el portal de asociaciones con datos incluidos en el navegador. No requiere OviAPI, base de datos ni archivo .env.

| Cuenta | Correo | Teléfono | Contraseña |
| --- | --- | --- | --- |
| Ana Salgado | prueba@prueba.com | +520000000000 | prueba1! |
| Luis Herrera | demo@demo.com | +523300000000 | prueba1! |

Ambas cuentas pueden ingresar usando su correo o su teléfono. Ana puede alternar entre dos asociaciones y Luis tiene una invitación para la segunda en Mi cuenta. Estas credenciales son públicas y solo sirven en esta rama.

## Ejecutar

    npm ci
    npm run dev

Abre http://127.0.0.1:5173. El Resumen, los ranchos afiliados y sus expedientes, las solicitudes y el archivo, el equipo, el historial y los reportes usan los datos incluidos en esta rama. El registro, los cambios de perfil, las resoluciones y las invitaciones se guardan en la memoria de la página. Recargar restablece esos datos. Las cuentas iniciales pueden mantener su sesión en la pestaña. Los códigos de acceso aparecen en pantalla y los formularios funcionan sin enviar correo ni SMS.

## Validación

    npm test
    npm run test:integration
    npm run lint
    npm run build
