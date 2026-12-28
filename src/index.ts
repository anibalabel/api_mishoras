import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { getFirebaseServices } from './config/firebaseAdmin';
import { createApp } from './app';

const port = process.env.PORT || 4000;
const services = getFirebaseServices();
const app = createApp({ services });

app.listen(port, () => {
  console.log(`MiHoras Cloud API escuchando en ${port}`);
});
