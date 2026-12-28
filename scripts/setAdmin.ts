import 'dotenv/config';
import { getFirebaseServices } from '../src/config/firebaseAdmin';

async function main() {
  const args = process.argv.slice(2);
  let targetUid = '';
  let targetEmail = '';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--email' && args[i + 1]) {
      targetEmail = args[i + 1];
      i += 1;
    } else if (!args[i].startsWith('--') && !targetUid) {
      targetUid = args[i];
    }
  }

  if (!targetUid && !targetEmail) {
    console.error('Uso:');
    console.error('  npm run set-admin -- <UID>');
    console.error('  npm run set-admin -- --email <correo@ejemplo.com>');
    process.exit(1);
  }

  const { authAdmin, db } = getFirebaseServices();

  if (!targetUid && targetEmail) {
    const user = await authAdmin.getUserByEmail(targetEmail);
    targetUid = user.uid;
    console.log(`Usuario encontrado: ${user.email} -> UID: ${targetUid}`);
  }

  await authAdmin.setCustomUserClaims(targetUid, { admin: true });

  const userRef = db.collection('users').doc(targetUid);
  const snap = await userRef.get();
  if (snap.exists) {
    await userRef.set({ role: 'admin' }, { merge: true });
  }

  console.log(`Rol admin asignado correctamente al usuario ${targetUid}.`);
  console.log('El usuario debe cerrar sesión y volver a entrar en el Panel Web para refrescar el token.');
}

main().catch((err) => {
  console.error('Error al asignar rol admin:', err);
  process.exit(1);
});
