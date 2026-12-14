# Brigada de Servicio

Juego arcade cooperativo 2D (HTML5 Canvas + Vanilla JS ES6 + CSS3) para **1 jugador (con Compas Bot IA)** y **multijugador online por salas e invitaciones** (hasta 6 personas, con bots opcionales para completar equipo).

## Jugar Online directo en GitHub Pages

👉 **[https://dalton3004.github.io/kostkagame/](https://dalton3004.github.io/kostkagame/)**

- **Modo Solo + Compas Bot IA**: funciona directo en el navegador.
- **Salas Online Serverless (Cloud Relay)**: al crear o unirte a una sala desde GitHub Pages sin servidor propio, el juego se conecta automáticamente vía **MQTT sobre WebSocket seguro (WSS)** para crear salas con código de 4 letras, compartir links de invitación (`?sala=XXXX`), ver salas abiertas y jugar en tiempo real desde cualquier lugar.

## Servidor propio opcional (LAN o Nube)

Si preferís usar tu propio servidor Node sin dependencias externas (`server/server.js`):

```bash
node server/server.js
# o
npm start
```

- **Local / Wi-Fi (LAN)**: entrá a `http://localhost:8000` (o `http://TU_IP:8000` en celulares de la misma red).
- **Nube (Render / Railway / Fly.io)**: desplegá `node server/server.js` y abrí la URL del servidor, o conectá GitHub Pages agregando `?server=wss://tu-servidor/ws`.