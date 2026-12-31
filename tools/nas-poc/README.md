# NAS への接続の試作（決定 0005）

Cloudflare の部屋（Durable Object）から、Workers VPC と Cloudflare Tunnel を通って自宅の NAS に届くかを確かめます。本番の `sabakan` には触りません。確かめたら、最後の「片付け」で全部消します。

## 用意するもの

- Mac（`ssh mcd@nas` で NAS に入れること、この LiM を `npm install` 済みであること）
- Cloudflare のダッシュボード（`sabakan` と同じアカウント）

## 1. 合言葉を 2 つ作る（Mac）

```sh
openssl rand -hex 32   # NAS_TOKEN（Worker と NAS で同じ値）
openssl rand -hex 16   # POC_KEY（試作の Worker を開くときの合言葉）
```

## 2. トンネルを作る（ダッシュボード）

1. Cloudflare のダッシュボードで **Workers VPC** を開き、**Tunnels** タブの **Create** を押します
2. 名前は `sabakan-nas` にして保存します
3. 画面に出るコマンドの中の **トークン**（`eyJ` で始まる長い文字列）だけを控えます。コマンドそのものは実行しません（Docker で動かすため）

## 3. NAS で動かす（ssh）

```sh
sudo mkdir -p /srv/apps/sabakan-poc && cd /srv/apps/sabakan-poc
# Mac から tools/nas-poc/nas/ の 3 つ（docker-compose.yml・probe.mjs・.env.example）をここへ置く
# 例（Mac で）：scp -i ~/.ssh/nas_ed25519 tools/nas-poc/nas/{docker-compose.yml,probe.mjs,.env.example} mcd@nas:/tmp/ のあと、NAS で sudo mv /tmp/{docker-compose.yml,probe.mjs,.env.example} .
sudo cp .env.example .env && sudo nano .env   # TUNNEL_TOKEN と NAS_TOKEN を入れる
sudo chmod 600 .env
sudo docker compose up -d
sudo docker compose logs cloudflared | tail   # 「Registered tunnel connection」が出ればつながった
```

ダッシュボードのトンネルが「Healthy」になれば OK です。

## 4. VPC Service を作る（ダッシュボード）

**Workers VPC** の **VPC Services** タブの **Create** で、次のとおりに入れます。

| 項目 | 値 |
| --- | --- |
| Service name | `sabakan-nas-probe` |
| Tunnel | `sabakan-nas` |
| Host | `probe` |
| Ports | HTTP `8080` |
| DNS resolver | Use tunnel as resolver |

作ったあとに出る **Service ID** を、`tools/nas-poc/wrangler.jsonc` の `<VPC_SERVICE_ID>` と置き換えます。

## 5. 試作の Worker を出す（Mac、LiM のフォルダで）

```sh
npx wrangler deploy -c tools/nas-poc/wrangler.jsonc
npx wrangler secret put NAS_TOKEN -c tools/nas-poc/wrangler.jsonc   # 1 で作った値
npx wrangler secret put POC_KEY -c tools/nas-poc/wrangler.jsonc     # 1 で作った値
```

## 6. 確かめる

ブラウザで `https://sabakan-nas-poc.<アカウント>.workers.dev/?key=<POC_KEY>` を開きます。2 行出ます。

- `"where":"worker"` … Worker から届いたか
- `"where":"durable-object"` … **部屋から届いたか（一番知りたいこと）**

`ok: true` と `ms`（かかった時間）を見ます。何度か開き直して、`ms` のおおよその値を控えてください。家の Wi-Fi と、スマホのモバイル回線の両方で開くと、なお良いです。

続けて、止まったときの動きも見ます。

```sh
sudo docker compose stop cloudflared   # NAS で
# → ブラウザで開き直し、error の中身と ms を控える
sudo docker compose start cloudflared
sudo reboot                            # NAS の再起動のあと、自動でつながり直すか
```

## 7. 結果を伝える

画面に出た 2 行（`error` があればそれも）と `ms` を、スレッドに貼ってください。

## 片付け

```sh
cd /srv/apps/sabakan-poc && sudo docker compose down && cd .. && sudo rm -r sabakan-poc   # NAS で
npx wrangler delete -c tools/nas-poc/wrangler.jsonc                                         # Mac で
```

本番でも同じトンネルを使う予定なので、ダッシュボードのトンネル `sabakan-nas` は残してかまいません。VPC Service `sabakan-nas-probe` は消します。
