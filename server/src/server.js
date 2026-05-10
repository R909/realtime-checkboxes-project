import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import path from "path";


import "./redis.js";

import { socketAuth } from "./auth/middleware.js";
import { socketRateLimit } from "./rateLimit/socketRateLimit.js";

import {
  toggleCheckbox,
  getInitialState
} from "./services/checkboxService.js";

import {
  pubClient,
  subClient
} from "./redis.js";

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || "*", credentials: true }));

import { registerGoogleAuthRoutes } from "./auth/googleRoutes.js";

registerGoogleAuthRoutes(app);

app.use(express.static(new URL("../../client/", import.meta.url).pathname));

app.get("/", (req, res) => {
  res.sendFile(new URL("../../client/index.html", import.meta.url).pathname);
});

app.get("/app.js", (req, res) => {
  res.sendFile(new URL("../../client/app.js", import.meta.url).pathname);
});

app.get("/style.css", (req, res) => {
  res.sendFile(new URL("../../client/style.css", import.meta.url).pathname);
});


const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

io.use(socketAuth);

io.on("connection", async (socket) => {
  console.log("Connected:", socket.id);

  const state = await getInitialState();

  socket.emit("initial_state", state);

  socket.on("toggle_checkbox", async ({ id }) => {

    const allowed = await socketRateLimit(socket.user.id);

    if (!allowed) {
      return;
    }

    const value = await toggleCheckbox(id);

    await pubClient.publish(
      "checkbox_updates",
      JSON.stringify({
        id,
        value
      })
    );
  });

  socket.on("disconnect", () => {
    console.log("Disconnected:", socket.id);
  });
});

await subClient.subscribe("checkbox_updates", (message) => {
  const data = JSON.parse(message);

  io.emit("checkbox_updated", data);
});

server.listen(8080, () => {
  console.log("Server running on port 8080");
});

