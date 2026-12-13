# Brigada de Servicio

Juego arcade cooperativo 2D (HTML5 Canvas + Vanilla JS ES6 + CSS3) con soporte para 1 jugador con **Compas Bot IA** y **multijugador online por salas e invitaciones** mediante WebSockets sin dependencias externas (`server/server.js`).

## Jugar en GitHub Pages

- **Modo Solo + Compas Bot IA**: funciona 100% directo desde GitHub Pages sin servidor.
- **Modo Online (Salas)**: GitHub Pages solo sirve archivos estáticos, por lo que para crear/unirse a salas online necesitás apuntar a un servidor Node corriendo `server/server.js` (por ejemplo en Render, Railway, Fly.io o tu PC).

## Cómo jugar Online con amigos

### Opción A — Deploy gratuito del servidor en la nube (Render / Railway / Fly.io)
1. Conectá este repositorio en [Render](https://render.com) o [Railway](https://railway.app) como **Web Service** con:
   - **Start Command**: `node server/server.js` (o `npm start`)
2. Una vez publicado (ej. `https://brigada-server.onrender.com`), tenés dos formas de jugar online:
   - Entrar directo a `https://brigada-server.onrender.com` (el mismo servidor sirve el juego + WebSockets + salas abiertas).
   - O usar GitHub Pages agregando `?server=wss://brigada-server.onrender.com/ws` a la URL; los links de invitación que copies conservarán `?server=` automáticamente.

### Opción B — En tu PC / Red local (LAN)
```bash
node server/server.js
# o
npm start
```
Abrí `http://localhost:8000` (o tu IP local `http://TU_IP:8000` para que se conecten desde el celular en el mismo Wi-Fi).