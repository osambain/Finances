// ===== Module de sécurité : hachage des codes d'accès =====
// Les codes (responsable + visiteurs) ne sont JAMAIS publiés en clair dans
// data.js : seule leur empreinte SHA-256 (avec sel fixe) est publiée.
// À la connexion, le site compare l'empreinte du code saisi.
// L'empreinte n'est pas réversible : lire data.js ne révèle aucun code.
(function () {
  "use strict";

  var SEL = "finances::v1::";

  // Constantes SHA-256
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  // hacherCode("monCode") → empreinte hexadécimale (64 caractères)
  window.hacherCode = function (texte) {
    var entree = SEL + String(texte == null ? "" : texte);
    // Conversion en octets UTF-8
    var octets = [];
    var uf;
    try { uf = unescape(encodeURIComponent(entree)); }
    catch (e) { uf = entree; }
    for (var i0 = 0; i0 < uf.length; i0++) octets.push(uf.charCodeAt(i0) & 0xff);
    var l = octets.length;
    var nbBlocs = Math.ceil((l + 9) / 64);
    var total = nbBlocs * 64;
    var mots = [];
    var i2;
    for (i2 = 0; i2 < total / 4; i2++) mots.push(0);
    for (i2 = 0; i2 < l; i2++) mots[i2 >> 2] |= octets[i2] << (24 - (i2 % 4) * 8);
    mots[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    var bits = l * 8;
    mots[total / 4 - 1] = bits >>> 0;
    mots[total / 4 - 2] = Math.floor(bits / 0x100000000);

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Array(64);

    for (var b = 0; b < nbBlocs; b++) {
      var t1, t2, t3;
      for (t1 = 0; t1 < 16; t1++) w[t1] = mots[b * 16 + t1] | 0;
      for (t2 = 16; t2 < 64; t2++) {
        var s0 = rotr(w[t2 - 15], 7) ^ rotr(w[t2 - 15], 18) ^ (w[t2 - 15] >>> 3);
        var s1 = rotr(w[t2 - 2], 17) ^ rotr(w[t2 - 2], 19) ^ (w[t2 - 2] >>> 10);
        w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) | 0;
      }
      var a = h0, bb = h1, c = h2, d = h3, e = h4, f = h5, g = h6, hh = h7;
      for (t3 = 0; t3 < 64; t3++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (hh + S1 + ch + K[t3] + w[t3]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & bb) ^ (a & c) ^ (bb & c);
        var temp2 = (S0 + maj) | 0;
        hh = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = bb; bb = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + hh) | 0;
    }
    function hex(x) { var s = (x >>> 0).toString(16); while (s.length < 8) s = "0" + s; return s; }
    return hex(h0) + hex(h1) + hex(h2) + hex(h3) + hex(h4) + hex(h5) + hex(h6) + hex(h7);
  };
})();
