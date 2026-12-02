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

## Probar / generar el .apk (misma estructura que Caja)

Desde `frontend/`:

| Qué | Cómo |
|---|---|
| Navegador | `iniciar-frontend.bat` → http://localhost:8100 |
| APK debug | `generar-apk.bat` → deja `../PostresMor-debug.apk` (fuera del repo) |

Necesitas el [SDK de Android](https://developer.android.com/studio) (`ANDROID_HOME`).
En cada APK nuevo sube `versionCode` / `versionName` en `android/app/build.gradle`
para instalar encima sin perder datos.

En la app: **Ajustes** → dirección `https://backend-production-000b40eb.up.railway.app`,
usuario `mor` y la clave de Railway (`APP_CLAVE`) → **Guardar y probar**.
