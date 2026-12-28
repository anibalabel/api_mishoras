"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_path_1 = __importDefault(require("node:path"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config({ path: node_path_1.default.resolve(__dirname, '../.env') });
const firebaseAdmin_1 = require("./config/firebaseAdmin");
const app_1 = require("./app");
const port = process.env.PORT || 4000;
const services = (0, firebaseAdmin_1.getFirebaseServices)();
const app = (0, app_1.createApp)({ services });
app.listen(port, () => {
    console.log(`MiHoras Cloud API escuchando en ${port}`);
});
