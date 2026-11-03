/* Built-in vocabulary lists for the Glosor mode: [word in the language, Swedish translation]. */
(function (root) {
  const VOCAB = {
    en: [
      ['apple', 'äpple'], ['house', 'hus'], ['school', 'skola'], ['friend', 'vän'], ['water', 'vatten'],
      ['family', 'familj'], ['brother', 'bror'], ['sister', 'syster'], ['morning', 'morgon'], ['evening', 'kväll'],
      ['kitchen', 'kök'], ['window', 'fönster'], ['chair', 'stol'], ['table', 'bord'], ['garden', 'trädgård'],
      ['flower', 'blomma'], ['weather', 'väder'], ['summer', 'sommar'], ['winter', 'vinter'], ['autumn', 'höst'],
      ['animal', 'djur'], ['horse', 'häst'], ['rabbit', 'kanin'], ['butterfly', 'fjäril'], ['bridge', 'bro'],
      ['mountain', 'berg'], ['island', 'ö'], ['beach', 'strand'], ['forest', 'skog'], ['river', 'flod'],
      ['city', 'stad'], ['street', 'gata'], ['village', 'by'], ['library', 'bibliotek'], ['hospital', 'sjukhus'],
      ['teacher', 'lärare'], ['doctor', 'läkare'], ['bread', 'bröd'], ['cheese', 'ost'], ['butter', 'smör'],
      ['chicken', 'kyckling'], ['vegetables', 'grönsaker'], ['breakfast', 'frukost'], ['dinner', 'middag'],
      ['pencil', 'blyertspenna'], ['notebook', 'anteckningsbok'], ['question', 'fråga'], ['answer', 'svar'],
      ['language', 'språk'], ['world', 'värld'], ['country', 'land'], ['beautiful', 'vacker'], ['happy', 'glad'],
      ['angry', 'arg'], ['tired', 'trött'], ['hungry', 'hungrig'], ['thirsty', 'törstig'], ['different', 'olika'],
      ['difficult', 'svår'], ['important', 'viktig'], ['interesting', 'intressant'], ['always', 'alltid'],
      ['never', 'aldrig'], ['together', 'tillsammans'], ['tomorrow', 'i morgon'], ['yesterday', 'i går'],
      ['because', 'eftersom'], ['through', 'genom'], ['between', 'mellan'], ['believe', 'tro'],
      ['remember', 'komma ihåg'], ['understand', 'förstå'], ['listen', 'lyssna'], ['write', 'skriva'],
      ['swim', 'simma'], ['travel', 'resa'], ['laugh', 'skratta'], ['knife', 'kniv'], ['daughter', 'dotter'],
      ['shoulder', 'axel'], ['holiday', 'semester'], ['weekend', 'helg'],
    ],
    es: [
      ['manzana', 'äpple'], ['casa', 'hus'], ['escuela', 'skola'], ['amigo', 'vän'], ['agua', 'vatten'],
      ['familia', 'familj'], ['hermano', 'bror'], ['hermana', 'syster'], ['noche', 'natt'], ['cocina', 'kök'],
      ['ventana', 'fönster'], ['silla', 'stol'], ['mesa', 'bord'], ['jardín', 'trädgård'], ['flor', 'blomma'],
      ['verano', 'sommar'], ['invierno', 'vinter'], ['otoño', 'höst'], ['primavera', 'vår'], ['caballo', 'häst'],
      ['conejo', 'kanin'], ['mariposa', 'fjäril'], ['puente', 'bro'], ['montaña', 'berg'], ['isla', 'ö'],
      ['playa', 'strand'], ['bosque', 'skog'], ['ciudad', 'stad'], ['calle', 'gata'], ['pueblo', 'by'],
      ['biblioteca', 'bibliotek'], ['profesor', 'lärare'], ['médico', 'läkare'], ['queso', 'ost'],
      ['mantequilla', 'smör'], ['pollo', 'kyckling'], ['verduras', 'grönsaker'], ['desayuno', 'frukost'],
      ['cena', 'middag'], ['lápiz', 'penna'], ['cuaderno', 'anteckningsbok'], ['pregunta', 'fråga'],
      ['respuesta', 'svar'], ['idioma', 'språk'], ['mundo', 'värld'], ['país', 'land'], ['bonito', 'vacker'],
      ['feliz', 'glad'], ['enfadado', 'arg'], ['cansado', 'trött'], ['difícil', 'svår'], ['importante', 'viktig'],
      ['siempre', 'alltid'], ['nunca', 'aldrig'], ['juntos', 'tillsammans'], ['ayer', 'i går'], ['porque', 'eftersom'],
      ['entre', 'mellan'], ['creer', 'tro'], ['recordar', 'komma ihåg'], ['entender', 'förstå'],
      ['escuchar', 'lyssna'], ['escribir', 'skriva'], ['nadar', 'simma'], ['viajar', 'resa'], ['cerveza', 'öl'],
      ['zapato', 'sko'], ['corazón', 'hjärta'], ['cabeza', 'huvud'], ['llave', 'nyckel'], ['lluvia', 'regn'],
      ['nieve', 'snö'], ['pájaro', 'fågel'], ['perro', 'hund'], ['gato', 'katt'], ['amarillo', 'gul'],
      ['verde', 'grön'], ['azul', 'blå'], ['naranja', 'apelsin'], ['hablar', 'prata'], ['trabajo', 'arbete'],
    ],
  };

  const api = { VOCAB };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpellVocab = api;
})(typeof window !== 'undefined' ? window : globalThis);
