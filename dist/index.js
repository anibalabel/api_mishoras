"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const firebaseAdmin_1 = require("./config/firebaseAdmin");
const app_1 = require("./app");
const port = Number.parseInt(process.env.PORT ?? '4000', 10);
const services = (0, firebaseAdmin_1.getFirebaseServices)();
const app = (0, app_1.createApp)({ services });
app.listen(port, () => {
    console.log(`MiHoras Cloud API escuchando en http://localhost:${port}`);
});
