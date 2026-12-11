/**
 * ESSAI DU COURRIEL DE RELANCE, SANS BOITE D'ENVOI REELLE.
 *
 * On ne peut pas verifier un envoi en lisant le code : SMTP est un dialogue, et c'est le
 * dialogue qui se trompe. Ce script dresse donc un FAUX SERVEUR SMTP sur la boucle locale,
 * fait partir un message par le vrai module d'envoi de l'application, et imprime ce que le
 * serveur a REELLEMENT recu — enveloppe, en-tetes et corps.
 *
 * CE QU'IL PROUVE : que le dialogue aboutit, que l'expediteur et le destinataire sont ceux
 * qu'on croit, que l'accent de << terminee >> et les guillemets du titre arrivent lisibles, et
 * que `Reply-To` porte bien l'adresse a laquelle l'employeur doit repondre pour renouveler.
 *
 * CE QU'IL NE PROUVE PAS : qu'une vraie boite acceptera le message. L'authentification et le
 * TLS ne sont pas exerces ici — c'est le premier envoi reel qui les tranchera.
 *
 *   npx tsx scripts/essai-courriel.ts
 */
import { createServer } from 'node:net';

const PORT = 2526;

const recu: string[] = [];

const serveur = createServer((socket) => {
  let dansLeCorps = false;
  socket.write('220 faux.local ESMTP\r\n');
  socket.on('data', (buf) => {
    const texte = buf.toString('utf8');
    if (dansLeCorps) {
      recu.push(texte);
      if (texte.includes('\r\n.\r\n') || texte.endsWith('.\r\n')) {
        dansLeCorps = false;
        socket.write('250 2.0.0 Ok: queued\r\n');
      }
      return;
    }
    for (const ligne of texte.split('\r\n').filter(Boolean)) {
      const haut = ligne.toUpperCase();
      if (haut.startsWith('EHLO') || haut.startsWith('HELO')) {
        socket.write('250-faux.local\r\n250 SIZE 10240000\r\n');
      } else if (haut.startsWith('MAIL FROM')) {
        recu.push('ENVELOPPE ' + ligne);
        socket.write('250 2.1.0 Ok\r\n');
      } else if (haut.startsWith('RCPT TO')) {
        recu.push('ENVELOPPE ' + ligne);
        socket.write('250 2.1.5 Ok\r\n');
      } else if (haut.startsWith('DATA')) {
        dansLeCorps = true;
        socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
      } else if (haut.startsWith('QUIT')) {
        socket.write('221 2.0.0 Bye\r\n');
        socket.end();
      } else {
        socket.write('250 2.0.0 Ok\r\n');
      }
    }
  });
});

await new Promise<void>((ok) => serveur.listen(PORT, '127.0.0.1', ok));

/* LES VARIABLES SONT POSEES AVANT D'IMPORTER LE MODULE, parce que env.ts valide la
 * configuration a l'import : un import place plus haut lirait un environnement incomplet et
 * arreterait le processus. */
process.env.SMTP_URL = `smtp://127.0.0.1:${PORT}`;
process.env.MAIL_FROM = 'WIN <noreply@win-dz.test>';
process.env.MAIL_REPONDRE_A = 'emploi@win-dz.test';
process.env.DATABASE_URL ??= 'postgres://essai@127.0.0.1:5432/essai';
process.env.JWT_SECRET ??= 'x'.repeat(32);
process.env.PUBLIC_BASE_URL ??= 'http://127.0.0.1:3001';

const { envoyerCourriel, courrielConfigure, fermerCourriel } = await import('../src/lib/courriel.js');

console.log('configure :', courrielConfigure());

await envoyerCourriel({
  a: 'employeur@exemple.dz',
  sujet: 'Votre annonce WIN se termine demain : Macon qualifie',
  texte: [
    'Bonjour,',
    '',
    "Votre annonce << Macon qualifie >> (Batiment Sud), publiee sur WIN pour 7 jours,",
    "arrive a son terme le 12 decembre 2026, 09:30 (heure d'Alger).",
    '',
    'La passe est terminee.',
  ].join('\n'),
});

await fermerCourriel();
serveur.close();

const brut = recu.join('');
console.log('\n--- CE QUE LE SERVEUR A RECU ---');
console.log(brut.trim());

/* VERIFICATIONS, et non simple affichage : un script d'essai qui se contente d'imprimer se lit
 * d'un oeil distrait et laisse passer ce qu'il montre. */
const exige = (nom: string, condition: boolean) => {
  console.log(`${condition ? 'OK  ' : 'ECHEC'} ${nom}`);
  if (!condition) process.exitCode = 1;
};

exige("l'enveloppe part de la boite d'envoi", brut.includes('MAIL FROM:<noreply@win-dz.test>'));
exige("l'enveloppe va a l'employeur", brut.includes('RCPT TO:<employeur@exemple.dz>'));
exige("Reply-To porte l'adresse de renouvellement", /Reply-To:\s*emploi@win-dz\.test/i.test(brut));
exige('le sujet est present', /Subject:.*(Macon|=\?UTF-8\?)/i.test(brut));
exige('le corps est termine par un point seul', /\r\n\.\r\n$/.test(brut));

/* LE CORPS EST ENCODE : nodemailer choisit quoted-printable ou base64 selon le contenu. On le
 * decode pour verifier que le texte arrive ENTIER, et non seulement qu'il est parti. */
const corps = brut.split('\r\n\r\n').slice(1).join('\r\n\r\n');
const transfert = /Content-Transfer-Encoding:\s*(\S+)/i.exec(brut)?.[1]?.toLowerCase() ?? '7bit';
const clair =
  transfert === 'base64'
    ? Buffer.from(corps.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64').toString('utf8')
    : corps
        .replace(/=\r\n/g, '')
        .replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const decode = transfert === 'base64' ? clair : Buffer.from(clair, 'binary').toString('utf8');
exige(`le corps arrive entier (${transfert})`, decode.includes('La passe est terminee.'));
exige('le titre de l annonce est lisible', decode.includes('Macon qualifie'));
