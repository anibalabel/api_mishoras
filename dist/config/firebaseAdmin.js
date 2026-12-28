"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getFirebaseServices = getFirebaseServices;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
let cachedServices = null;
function getFirebaseServices() {
    if (cachedServices) {
        return cachedServices;
    }
    if (!(0, app_1.getApps)().length) {
        const projectId = process.env.FIREBASE_PROJECT_ID;
        const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
        const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
        if (projectId && clientEmail && privateKey) {
            (0, app_1.initializeApp)({
                credential: (0, app_1.cert)({
                    projectId,
                    clientEmail,
                    privateKey,
                }),
            });
        }
        else {
            (0, app_1.initializeApp)({
                credential: (0, app_1.applicationDefault)(),
            });
        }
    }
    const rawAuth = (0, auth_1.getAuth)();
    const authAdmin = {
        verifyIdToken: async (idToken, checkRevoked) => {
            const decoded = await rawAuth.verifyIdToken(idToken, checkRevoked);
            return decoded;
        },
        deleteUser: (uid) => rawAuth.deleteUser(uid),
        getUserByEmail: async (email) => {
            const user = await rawAuth.getUserByEmail(email);
            return { uid: user.uid, email: user.email };
        },
        setCustomUserClaims: (uid, claims) => rawAuth.setCustomUserClaims(uid, claims),
    };
    cachedServices = {
        authAdmin,
        db: (0, firestore_1.getFirestore)(),
    };
    return cachedServices;
}
