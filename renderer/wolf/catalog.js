// Wolf Store's own shelves. Everything else comes from Flathub (search, Popular, all games).
//   id      Flathub app id, or "web:<name>" for something that opens full screen in the browser
//   tab     games | apps | watch   (which tab it shows on)
//   blurb   our own one-liner (Flathub's text is often written for desktops)
//   about   our own longer text (paragraphs), shown before Flathub's
//   video   a YouTube trailer (official where one exists)
//   icon    the app's own icon (as on phones), instead of Flathub's
//   url     web apps: what opens
//   appstore  its App Store id: pictures, description, version and rating are read from there, live

// The apps' own icons, as their App Store pages show them.
const IC = (k) => `https://is1-ssl.mzstatic.com/image/thumb/${ICONS[k]}`;
const ICONS = {
  roblox: 'Purple221/v4/f8/aa/f5/f8aaf5f9-fd74-689d-2173-95fb48511191/AppIcon-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
  minecraft: 'Purple221/v4/3a/e8/95/3ae8956b-169c-e9c8-97da-7f87c889d8be/AppIcon-0-0-1x_U007emarketing-0-10-0-85-220.png/512x512bb.jpg',
  fortnite: 'Purple221/v4/0f/e5/2a/0fe52ad8-fc20-ad6c-8b42-cb67dfe235ac/AppIcon-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg',
  discord: 'Purple221/v4/e9/8d/f9/e98df9c6-cd48-9dd4-5bdb-b50cbe708671/AppIcon-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
  spotify: 'Purple211/v4/64/cd/17/64cd17f1-38e2-34d0-4c84-2237462a742c/AppIcon-0-0-1x_U007epad-0-1-0-0-85-220.png/512x512bb.jpg',
  youtube: 'Purple211/v4/6c/4b/03/6c4b03a5-e5ed-bc74-e71f-e9f2bb3ec97b/logo_youtube_2024_q4_color-0-0-1x_U007emarketing-0-0-0-7-0-0-0-85-220.png/512x512bb.jpg',
  netflix: 'Purple221/v4/fa/55/b4/fa55b423-2631-0d22-b5b1-786f735e57c6/AppIcon-0-0-1x_U007epad-0-1-0-sRGB-0-85-220.png/512x512bb.jpg',
  tiktok: 'Purple221/v4/7e/8b/cb/7e8bcba5-8ac4-49f1-9935-652ef16899e1/TikTok_AppIcon26-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
  instagram: 'Purple211/v4/74/e2/c2/74e2c225-72f6-7f03-8348-7170809c3e88/Prod-0-0-1x_U007epad-0-0-0-1-0-0-sRGB-85-220.png/512x512bb.jpg',
  whatsapp: 'Purple221/v4/ea/42/4f/ea424f0c-4c75-0d57-a153-41937b4cb6a5/AppIcon-0-0-1x_U007epad-0-0-0-1-0-0-sRGB-0-85-220.png/512x512bb.jpg',
  telegram: 'Purple221/v4/56/ac/ad/56acad2f-4fe5-20f6-3ef3-e6a4f7de6a30/Telegram-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
  disneyplus: 'Purple221/v4/0f/82/9c/0f829cae-8083-b346-c954-33ccde053237/AppIcon-0-0-1x_U007emarketing-0-8-0-0-0-85-220.png/512x512bb.jpg',
  primevideo: 'Purple221/v4/c7/81/de/c781de16-688e-5d6f-f5b1-689dce2f74e1/AppIcon-0-0-1x_U007epad-0-1-0-0-85-220.png/512x512bb.jpg',
  max: 'Purple211/v4/9f/06/36/9f0636f9-2a00-d362-c93b-7bd6429f32d5/AppIcon-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg',
  twitch: 'Purple211/v4/2f/18/30/2f1830a3-850d-2348-ac3e-be27bfb7efcc/TwitchAppIcon-0-0-1x_U007epad-0-1-0-0-sRGB-0-0-0-85-220.png/512x512bb.jpg',
  crunchyroll: 'Purple211/v4/65/ca/41/65ca4195-32cd-b80a-a28e-15fbf0d542f9/AppIcon-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
  ytmusic: 'Purple221/v4/c7/64/d3/c764d335-d622-11f4-da72-2838f643f1c9/logo_youtube_music_2024_q4_color-0-0-1x_U007emarketing-0-0-0-7-0-0-0-85-220.png/512x512bb.jpg',
  xbox: 'Purple221/v4/57/ec/c3/57ecc381-d729-e437-9e06-48e7766d35de/AppIcon-1x_U007epad-0-1-85-220-0.png/512x512bb.jpg',
  signal: 'Purple211/v4/99/1b/fa/991bfad8-b33e-f009-4044-abf152b63705/AppIcon-0-0-1x_U007epad-0-0-0-1-0-0-sRGB-0-85-220.png/512x512bb.jpg',
};

export const CATALOG = [
  // ---- Games
  { id: 'org.vinegarhq.Sober', name: 'Roblox', tab: 'games', video: 'sme76WoJ_-U', icon: IC('roblox'), appstore: 431946152,
    blurb: 'Play millions of experiences with your friends, on your TV.',
    about: ['Jump into Adopt Me!, Brookhaven, Blox Fruits, Tower of Hell and millions more, with your controller.', 'Sign in with your Roblox account the first time. Your friends, avatar and Robux are all there.'] },
  { id: 'com.mojang.Minecraft', name: 'Minecraft', tab: 'games', video: 'qNMfF9TYETM', icon: IC('minecraft'), appstore: 479516143,
    blurb: 'Build, explore and survive in a world made of blocks.',
    about: ['The official Minecraft Launcher. Sign in with the Microsoft account that owns Minecraft, and play Java Edition with your friends.'] },
  { id: 'web:fortnite', name: 'Fortnite', tab: 'games', video: 'WJW-bzXZM8M', icon: IC('fortnite'), appstore: 6483539426, cloud: true, url: 'https://www.xbox.com/play/games/fortnite/BT5P2X999VH2',
    blurb: 'Battle Royale, free. Streams from Xbox Cloud Gaming.',
    about: ['Fortnite can\'t be installed on this TV: Epic blocks Linux in its anti-cheat, on every store. So Wolf TV plays it from the cloud: Xbox Cloud Gaming streams it to you, free, with your controller.', 'Sign in once with a Microsoft account. Your Epic account and skins come with you.'] },
  { id: 'web:xcloud', name: 'Xbox Cloud Gaming', tab: 'games', icon: IC('xbox'), appstore: 736179781, cloud: true, url: 'https://www.xbox.com/play',
    blurb: 'Hundreds of Xbox games streamed to your TV.', about: ['Fortnite is free; with Game Pass Ultimate you get hundreds more. Sign in with your Microsoft account.'] },
  { id: 'sh.ppy.osu', name: 'osu!', tab: 'games', video: 'ut_SOreClcc', blurb: 'The rhythm game: click, slide and spin to the beat.' },
  { id: 'net.supertuxkart.SuperTuxKart', name: 'SuperTuxKart', tab: 'games', video: 'KUVAuvadM80', blurb: 'Kart racing for up to 4 players on one TV, or online.' },
  { id: 'com.github.Anuken.Mindustry', name: 'Mindustry', tab: 'games', video: 'EM6AyS8ZNzg', blurb: 'Build factories and defend them, alone or with friends.' },
  { id: 'net.veloren.airshipper', name: 'Veloren', tab: 'games', video: '604JC5QdYQE', blurb: 'A huge world to explore together, like an online RPG.' },
  { id: 'org.luanti.luanti', name: 'Luanti', tab: 'games', blurb: 'A free block game with thousands of worlds to download.' },
  { id: 'org.xonotic.Xonotic', name: 'Xonotic', tab: 'games', video: '9Zsp1ahGgWE', blurb: 'Fast arena shooter, free and online.' },
  { id: 'com.play0ad.zeroad', name: '0 A.D.', tab: 'games', video: 'OioSaUJQ-5A', blurb: 'Build an empire and fight historic battles.' },
  { id: 'org.openttd.OpenTTD', name: 'OpenTTD', tab: 'games', video: 'fXkbb6yPjYo', blurb: 'Build trains, roads and ships, and run a transport empire.' },
  { id: 'tw.ddnet.ddnet', name: 'DDNet', tab: 'games', video: 'xwyk4hPZM1g', blurb: 'The hardest co-op platformer, with thousands of maps.' },
  { id: 'org.hedgewars.Hedgewars', name: 'Hedgewars', tab: 'games', video: 'S0RYw52LnEo', blurb: 'Turn-based battles between teams of hedgehogs.' },
  { id: 'org.supertuxproject.SuperTux', name: 'SuperTux', tab: 'games', video: 'PQedJ3SX8s0', blurb: 'A classic jump-and-run adventure.' },
  { id: 'com.heroicgameslauncher.hgl', name: 'Epic Games and GOG', tab: 'games', blurb: 'Your Epic Games and GOG games, and the free weekly games.' },
  // ---- Watch and listen
  { id: 'web:netflix', name: 'Netflix', tab: 'watch', url: 'https://www.netflix.com', icon: IC('netflix'), appstore: 363590051, blurb: 'Series, films and documentaries.' },
  { id: 'web:youtube', name: 'YouTube', tab: 'watch', url: 'https://www.youtube.com/tv', tvAgent: true, icon: IC('youtube'), appstore: 544007664, blurb: 'YouTube\'s TV app, made for the controller.' },
  { id: 'com.spotify.Client', name: 'Spotify', tab: 'watch', icon: IC('spotify'), appstore: 324684580, blurb: 'All your music and podcasts.' },
  { id: 'web:disneyplus', name: 'Disney+', tab: 'watch', url: 'https://www.disneyplus.com', icon: IC('disneyplus'), appstore: 1446075923, blurb: 'Disney, Pixar, Marvel, Star Wars and more.' },
  { id: 'web:primevideo', name: 'Prime Video', tab: 'watch', url: 'https://www.primevideo.com', icon: IC('primevideo'), appstore: 545519333, blurb: 'Films and series with Amazon Prime.' },
  { id: 'web:max', name: 'HBO Max', tab: 'watch', url: 'https://play.max.com', icon: IC('max'), appstore: 1666653815, blurb: 'HBO series, Warner films and more.' },
  { id: 'web:twitch', name: 'Twitch', tab: 'watch', url: 'https://www.twitch.tv', icon: IC('twitch'), appstore: 460177396, blurb: 'Watch your favourite streamers live.' },
  { id: 'web:crunchyroll', name: 'Crunchyroll', tab: 'watch', url: 'https://www.crunchyroll.com', icon: IC('crunchyroll'), appstore: 329913454, blurb: 'Anime, the day it comes out in Japan.' },
  { id: 'web:ytmusic', name: 'YouTube Music', tab: 'watch', url: 'https://music.youtube.com', icon: IC('ytmusic'), appstore: 1017492454, blurb: 'Songs, albums and music videos.' },
  // ---- Social
  { id: 'com.discordapp.Discord', name: 'Discord', tab: 'apps', icon: IC('discord'), appstore: 985746746, blurb: 'Talk, play and hang out with your friends.' },
  { id: 'web:tiktok', name: 'TikTok', tab: 'apps', url: 'https://www.tiktok.com', icon: IC('tiktok'), appstore: 835599320, blurb: 'Short videos, on the big screen.' },
  { id: 'com.rtosta.zapzap', name: 'WhatsApp', tab: 'apps', icon: IC('whatsapp'), appstore: 310633997, blurb: 'Your WhatsApp chats on the TV.' },
  { id: 'web:instagram', name: 'Instagram', tab: 'apps', url: 'https://www.instagram.com', icon: IC('instagram'), appstore: 389801252, blurb: 'Photos, Reels and Stories.' },
  { id: 'org.telegram.desktop', name: 'Telegram', tab: 'apps', icon: IC('telegram'), appstore: 686449807, blurb: 'Fast, simple messaging.' },
  { id: 'org.signal.Signal', name: 'Signal', tab: 'apps', icon: IC('signal'), appstore: 874139669, blurb: 'Private messaging.' },
];

export const BY_ID = new Map(CATALOG.map((e) => [e.id, e]));

/** Always on Wolf TV (comes with it): shown as installed, never removed. */
export const BUILT_IN = new Set(['com.valvesoftware.Steam']);

/** The big rotating banner on Discover: the ones with a trailer. */
export const FEATURED = ['org.vinegarhq.Sober', 'web:fortnite', 'com.mojang.Minecraft', 'net.supertuxkart.SuperTuxKart', 'sh.ppy.osu'];

/** Discover's shelves: [title, ids or a filter]. */
export const DISCOVER = [
  ['Most popular', ['org.vinegarhq.Sober', 'com.mojang.Minecraft', 'web:fortnite', 'com.discordapp.Discord', 'web:youtube', 'web:netflix', 'com.spotify.Client', 'web:tiktok', 'com.rtosta.zapzap', 'sh.ppy.osu']],
  ['Watch and listen', (e) => e.tab === 'watch'],
  ['Free games', (e) => e.tab === 'games' && !e.cloud && !['org.vinegarhq.Sober', 'com.mojang.Minecraft', 'com.heroicgameslauncher.hgl'].includes(e.id)],
  ['Chat and friends', (e) => e.tab === 'apps'],
  ['Play from the cloud', (e) => e.cloud],
];

/**
 * Windows 11 (Wolf TV's PC): only what has a Windows version (main/wolf/store-win.js says which),
 * and Fortnite is the real game (through the Epic Games Launcher) instead of the cloud.
 */
export function useWindowsCatalog(ids) {
  const ok = new Set(ids || []);
  for (let i = CATALOG.length - 1; i >= 0; i--) {
    const e = CATALOG[i];
    if (!ok.has(e.id) && !(e.id.startsWith('web:') && e.url)) { CATALOG.splice(i, 1); BY_ID.delete(e.id); }
  }
  const fn = BY_ID.get('web:fortnite');
  if (fn) Object.assign(fn, {
    cloud: false,
    blurb: 'Battle Royale, free. Installs with the Epic Games Launcher.',
    about: ['Wolf TV installs the Epic Games Launcher; sign in once with your Epic account and Fortnite downloads by itself.', 'Your skins, V-Bucks and friends are all there. Play with your controller.'],
  });
  const wa = BY_ID.get('com.rtosta.zapzap');
  if (wa) wa.blurb = 'WhatsApp Web, full screen on your TV.';
  for (const d of DISCOVER) if (Array.isArray(d[1])) d[1] = d[1].filter((id) => BY_ID.has(id));
  for (let i = FEATURED.length - 1; i >= 0; i--) if (!BY_ID.has(FEATURED[i])) FEATURED.splice(i, 1);
}
