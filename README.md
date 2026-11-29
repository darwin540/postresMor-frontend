# Postres Mor — App Android

App para llevar el negocio de lasañas desde el celular: cuántas hay hechas, cuántas encargadas y por quién,
quién debe, quién pagó y con qué método.
El servidor vive en [postresMor-backend](https://github.com/darwin540/postresMor-backend)
(diseño completo en su `docs/diseno.md`).

- Ionic 9 · Angular 22 · Capacitor 8
- **Primero local:** todo se guarda en el celular (IndexedDB) y se ve al instante. Los cambios quedan en una
  cola y se envían a `/api/sync` cuando hay conexión; luego se baja lo nuevo. Gana la edición más reciente.

## Pantallas

Inicio (resumen y quién me debe) · Pedidos · Inventario · Clientes · Ajustes (servidor, usuario, clave).

## Probar en el navegador

```bash
npm install
npm start -- --port 8100     # http://localhost:8100 → Ajustes → dirección del servidor
npx ng test --no-watch       # tests
npx ng lint
```

Para tener un servidor local, en el repo del backend: `./mvnw spring-boot:test-run -Dspring-boot.run.profiles=test`
(dirección `http://localhost:8080`, usuario `mor`, clave `clave-de-prueba`).

## Generar el .apk

Necesitas [Android Studio](https://developer.android.com/studio).

```bash
npm install
npm run build
npx cap add android      # solo la primera vez
npx cap sync android
npx cap open android     # abre Android Studio
```

En Android Studio: **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. Copia el `.apk` al celular e instálalo
(Android pedirá permitir "instalar apps de origen desconocido").

En la app: **Ajustes** → dirección `https://backend-production-000b40eb.up.railway.app`, usuario `mor` y la clave
configurada en Railway (`APP_CLAVE`) → **Guardar y probar**.
