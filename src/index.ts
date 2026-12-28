import 'dotenv/config';
import { getFirebaseServices } from './config/firebaseAdmin';
import { createApp } from './app';

const port = Number.parseInt(process.env.PORT ?? '4000', 10);
const services = getFirebaseServices();
const app = createApp({ services });

app.listen(port, () => {
  console.log(`MiHoras Cloud API escuchando en http://localhost:${port}`);
});
