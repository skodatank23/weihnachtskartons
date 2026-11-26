<?php
// Vorlage. Auf dem Server als kartons-config.php EINE Ebene ÜBER dem Web-Ordner ablegen
// (z. B. /var/www/kartons-config.php, wenn die App in /var/www/kartons/ liegt).
return [
  // Hier liegen Datenbank, Fotos, Anmeldungen und Sicherungen. Muss außerhalb des Web-Ordners sein.
  'data_dir' => '/var/www/kartons-data',
  // Langer Zufallswert für die Foto-Links. Erzeugen mit:  php -r "echo bin2hex(random_bytes(32));"
  'secret' => 'HIER-ZUFALLSWERT-EINTRAGEN',
];
