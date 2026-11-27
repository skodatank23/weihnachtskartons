<?php
// Web-Push senden (Bibliothek minishlink/web-push in lib_dir). Abgelaufene Geräte werden zurückgemeldet.
use Minishlink\WebPush\WebPush;
use Minishlink\WebPush\Subscription;

function sendPush(array $subs, array $payload, array $cfg): array {
  require_once rtrim($cfg['lib_dir'] ?? '/var/www/inventar-lib', '/') . '/vendor/autoload.php';
  $wp = new WebPush(['VAPID' => [
    'subject' => $cfg['vapid_subject'] ?? 'https://inventar.miami17.de',
    'publicKey' => $cfg['vapid_public'], 'privateKey' => $cfg['vapid_private'],
  ]], ['TTL' => 6 * 3600, 'urgency' => 'normal']);
  $json = json_encode($payload, JSON_UNESCAPED_UNICODE);
  foreach ($subs as $s) $wp->queueNotification(Subscription::create($s['sub']), $json);
  $sent = 0; $gone = [];
  foreach ($wp->flush() as $report) {
    if ($report->isSuccess()) $sent++;
    elseif ($report->isSubscriptionExpired()) $gone[] = $report->getEndpoint();
  }
  return ['sent' => $sent, 'gone' => $gone];
}
