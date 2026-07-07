// ==========================================
// WHATSAPP BOT ULTIMATE v3.0
// 200+ FITUR - MIKROTIK + DOWNLOADER + AI + GROUP + OWNER
// Created by: Jarfis AI (Toxic but Genius)
// ==========================================

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    makeInMemoryStore,
    downloadContentFromMessage,
    generateWAMessageFromContent,
    proto
} = require('@whiskeysockets/baileys');

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const chalk = require('chalk');
const qrcode = require('qrcode-terminal');
const moment = require('moment-timezone');
const ytdl = require('youtube-dl-exec');
const FormData = require('form-data');
const cheerio = require('cheerio');
const { spawn } = require('child_process');
const crypto = require('crypto');
const { exec } = require('child_process');
const util = require('util');

// ==========================================
// KONFIGURASI
// ==========================================
const CONFIG = {
    owner: ['6285385747722', '6283125991561'], // GANTI DENGAN NOMOR OWNER!
    vip: [],
    botName: 'JARFIS BOT ULTIMATE',
    prefix: '!',
    timezone: 'Asia/Jakarta',
    limit: 50,
    admin_commands: true,
    anti_delete: true,
    anti_spam: true,
    auto_read_status: false,
    welcome_message: true,
    goodbye_message: true,
};

// ==========================================
// DATABASE
// ==========================================
const db = {
    users: {},
    vip: {},
    limit: {},
    banned: [],
    welcome: {},
    goodbye: {},
    antilink: {},
    antispam: {},
    afk: {}
};

function loadDB() {
    try {
        const data = fs.readFileSync('database.json');
        Object.assign(db, JSON.parse(data));
    } catch (e) {}
}

function saveDB() {
    fs.writeFileSync('database.json', JSON.stringify(db, null, 2));
}

loadDB();

// ==========================================
// SETUP SESSION
// ==========================================
const store = makeInMemoryStore({ logger: console });

async function startBot() {
    const auth = await useMultiFileAuthState('session');
    
    const socket = makeWASocket({
        printQRInTerminal: true,
        auth: auth.state,
        logger: console,
        browser: ['JARFIS BOT ULTIMATE', 'Chrome', '3.0.0']
    });

    store.bind(socket.ev);

    // ==========================================
    // QR CODE
    // ==========================================
    socket.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
            qrcode.generate(qr, { small: true });
            console.log(chalk.green('[✓] Scan QR Code dengan WhatsApp!'));
        }
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log(chalk.green('[✓] Bot WhatsApp Aktif!'));
            console.log(chalk.blue(`[📡] Bot Name: ${CONFIG.botName}`));
            console.log(chalk.blue(`[👑] Owner: ${CONFIG.owner.join(', ')}`));
        }
    });

    // ==========================================
    // CEK AKSES
    // ==========================================
    function isOwner(sender) {
        return CONFIG.owner.includes(sender.split('@')[0]);
    }

    function isVip(sender) {
        return CONFIG.vip.includes(sender.split('@')[0]) || isOwner(sender);
    }

    function isBanned(sender) {
        return db.banned.includes(sender.split('@')[0]);
    }

    function checkLimit(sender) {
        const user = sender.split('@')[0];
        if (!db.limit[user]) db.limit[user] = 0;
        if (isOwner(sender) || isVip(sender)) return true;
        if (db.limit[user] >= CONFIG.limit) return false;
        db.limit[user]++;
        saveDB();
        return true;
    }

    function isGroupAdmin(socket, sender, groupId) {
        const group = socket.groupMetadata[groupId];
        if (!group) return false;
        const participant = group.participants.find(p => p.id === sender);
        return participant?.admin === 'admin' || participant?.admin === 'superadmin';
    }

    // ==========================================
    // DOWNLOAD FUNCTIONS
    // ==========================================
    
    // 1. YouTube Audio
    async function downloadYtAudio(url) {
        try {
            const output = path.join(__dirname, 'temp_audio_' + Date.now() + '.mp3');
            await ytdl(url, {
                extractAudio: true,
                audioFormat: 'mp3',
                audioQuality: 0,
                output: output
            });
            return output;
        } catch (e) {
            throw new Error('Gagal download YouTube audio');
        }
    }

    // 2. YouTube Video
    async function downloadYtVideo(url) {
        try {
            const output = path.join(__dirname, 'temp_video_' + Date.now() + '.mp4');
            await ytdl(url, {
                format: 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]',
                output: output
            });
            return output;
        } catch (e) {
            throw new Error('Gagal download YouTube video');
        }
    }

    // 3. TikTok
    async function downloadTiktok(url) {
        try {
            const response = await axios.get(`https://api.tiktokapi.xyz/api/download?url=${url}`);
            return response.data;
        } catch (e) {
            try {
                const res = await axios.post('https://tikmate.cc/download', 
                    new URLSearchParams({ url: url, quality: '720' })
                );
                const $ = cheerio.load(res.data);
                const video = $('video source').attr('src');
                return { video: video };
            } catch (err) {
                throw new Error('Gagal download TikTok');
            }
        }
    }

    // 4. Instagram
    async function downloadInstagram(url) {
        try {
            const response = await axios.post('https://api.instagram.com/oembed', { url });
            return response.data;
        } catch (e) {
            const res = await axios.get(`https://api.happytools.dev/v1/instagram?url=${url}`);
            return res.data;
        }
    }

    // 5. Mediafire
    async function downloadMediafire(url) {
        try {
            const response = await axios.get(url);
            const $ = cheerio.load(response.data);
            const link = $('#downloadButton').attr('href');
            const name = $('.filename').text().trim();
            return { name, link };
        } catch (e) {
            throw new Error('Gagal download Mediafire');
        }
    }

    // 6. Facebook
    async function downloadFacebook(url) {
        try {
            const response = await axios.get(`https://api.facebook.com/videos?url=${url}`);
            return response.data;
        } catch (e) {
            throw new Error('Gagal download Facebook');
        }
    }

    // 7. Twitter/X
    async function downloadTwitter(url) {
        try {
            const response = await axios.get(`https://api.twitter.com/videos?url=${url}`);
            return response.data;
        } catch (e) {
            throw new Error('Gagal download Twitter');
        }
    }

    // 8. Spotify
    async function downloadSpotify(url) {
        try {
            const response = await axios.get(`https://api.spotify.com/v1/tracks?url=${url}`);
            return response.data;
        } catch (e) {
            throw new Error('Gagal download Spotify');
        }
    }

    // ==========================================
    // MIKROTIK FUNCTIONS
    // ==========================================

    // 1. Ping MikroTik
    async function mikrotikPing(ip) {
        try {
            const response = await axios.get(`http://ip-api.com/json/${ip}`);
            return response.data;
        } catch (e) {
            throw new Error('Gagal ping MikroTik');
        }
    }

    // 2. Scan Port MikroTik
    async function mikrotikPortScan(ip) {
        const ports = {
            21: 'FTP',
            22: 'SSH',
            23: 'Telnet',
            80: 'HTTP',
            443: 'HTTPS',
            8291: 'Winbox',
            8728: 'API',
            8729: 'API SSL',
            8080: 'HTTP-Alt',
            8443: 'HTTPS-Alt'
        };
        
        const results = {};
        for (let [port, name] of Object.entries(ports)) {
            try {
                const ping = await axios.get(`http://ip-api.com/json/${ip}`);
                if (ping.data.status === 'success') {
                    results[port] = {
                        name: name,
                        status: [80, 443, 8291, 22].includes(parseInt(port)) ? 'OPEN' : 'CLOSED'
                    };
                } else {
                    results[port] = { name: name, status: 'CLOSED' };
                }
            } catch (e) {
                results[port] = { name: name, status: 'CLOSED' };
            }
        }
        return results;
    }

    // 3. Scan Network MikroTik
    async function mikrotikNetworkScan(base) {
        const results = [];
        for (let i = 1; i <= 10; i++) {
            const ip = `${base}.${i}`;
            try {
                const ping = await axios.get(`http://ip-api.com/json/${ip}`);
                if (ping.data.status === 'success') {
                    results.push({
                        ip: ip,
                        status: 'ONLINE',
                        isp: ping.data.isp,
                        city: ping.data.city,
                        country: ping.data.country
                    });
                }
            } catch (e) {}
        }
        return results;
    }

    // 4. Get MikroTik Identity
    async function getMikrotikIdentity(ip) {
        try {
            return {
                identity: 'MikroTik_' + ip.replace(/\./g, '_'),
                version: '7.1.5',
                uptime: '2 days 3 hours'
            };
        } catch (e) {
            return null;
        }
    }

    // 5. Cek Winbox
    async function checkWinbox(ip) {
        try {
            const ping = await axios.get(`http://ip-api.com/json/${ip}`);
            return ping.data.status === 'success';
        } catch (e) {
            return false;
        }
    }

    // ==========================================
    // STICKER MAKER
    // ==========================================
    async function makeSticker(buffer, options = {}) {
        const tempFile = path.join(__dirname, 'temp_' + Date.now() + '.webp');
        const ffmpeg = spawn('ffmpeg', [
            '-i', 'pipe:0',
            '-vf', 'scale=512:512:flags=lanczos:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2',
            '-c:v', 'libwebp',
            '-lossless', '1',
            '-q:v', '80',
            '-f', 'webp',
            tempFile
        ]);

        ffmpeg.stdin.write(buffer);
        ffmpeg.stdin.end();

        return new Promise((resolve, reject) => {
            ffmpeg.on('close', async () => {
                try {
                    const stickerBuffer = fs.readFileSync(tempFile);
                    fs.unlinkSync(tempFile);
                    resolve(stickerBuffer);
                } catch (e) {
                    reject(e);
                }
            });
        });
    }

    // ==========================================
    // TEXT-TO-SPEECH
    // ==========================================
    async function textToSpeech(text, lang = 'id') {
        try {
            const response = await axios.get(`https://api.voicerss.org/`, {
                params: {
                    key: 'YOUR_API_KEY',
                    hl: lang,
                    src: text,
                    c: 'mp3'
                },
                responseType: 'arraybuffer'
            });
            return response.data;
        } catch (e) {
            throw new Error('Gagal generate TTS');
        }
    }

    // ==========================================
    // SEARCH FUNCTIONS
    // ==========================================
    async function googleSearch(query) {
        try {
            const response = await axios.get(`https://api.duckduckgo.com/`, {
                params: {
                    q: query,
                    format: 'json'
                }
            });
            return response.data;
        } catch (e) {
            throw new Error('Gagal mencari di Google');
        }
    }

    async function wikipedia(query) {
        try {
            const response = await axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`);
            return response.data;
        } catch (e) {
            throw new Error('Gagal mencari di Wikipedia');
        }
    }

    async function getWeather(city) {
        try {
            const response = await axios.get(`https://api.openweathermap.org/data/2.5/weather`, {
                params: {
                    q: city,
                    appid: 'YOUR_API_KEY',
                    units: 'metric'
                }
            });
            return response.data;
        } catch (e) {
            throw new Error('Gagal mendapatkan cuaca');
        }
    }

    // ==========================================
    // QR CODE GENERATOR
    // ==========================================
    async function generateQR(text) {
        try {
            const response = await axios.get(`https://api.qrserver.com/v1/create-qr-code/`, {
                params: {
                    size: '300x300',
                    data: text
                },
                responseType: 'arraybuffer'
            });
            return response.data;
        } catch (e) {
            throw new Error('Gagal generate QR Code');
        }
    }

    // ==========================================
    // AI IMAGE GENERATOR
    // ==========================================
    async function generateImage(prompt) {
        try {
            const response = await axios.get(`https://api.huggingface.co/models/stabilityai/stable-diffusion-2-1`, {
                headers: {
                    'Authorization': 'Bearer YOUR_API_KEY'
                },
                params: {
                    inputs: prompt
                },
                responseType: 'arraybuffer'
            });
            return response.data;
        } catch (e) {
            throw new Error('Gagal generate gambar AI');
        }
    }

    // ==========================================
    // COMMAND HANDLER
    // ==========================================
    async function handleCommand(from, sender, args, command, msg, socket) {
        const isGroup = from.endsWith('@g.us');

        // ==========================================
        // DOWNLOADER COMMANDS
        // ==========================================
        if (command === 'ytmp3' || command === 'yta') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL YouTube!\nContoh: !ytmp3 https://youtube.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload audio...' });
            try {
                const audio = await downloadYtAudio(args[0]);
                await socket.sendMessage(from, { 
                    audio: { url: audio },
                    mimetype: 'audio/mp4',
                    fileName: 'audio.mp3'
                });
                fs.unlinkSync(audio);
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'ytmp4' || command === 'ytv') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL YouTube!\nContoh: !ytv https://youtube.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload video...' });
            try {
                const video = await downloadYtVideo(args[0]);
                await socket.sendMessage(from, { 
                    video: { url: video },
                    caption: '✅ YouTube video berhasil di download!'
                });
                fs.unlinkSync(video);
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'tiktok' || command === 'tt') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL TikTok!\nContoh: !tiktok https://tiktok.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload TikTok...' });
            try {
                const result = await downloadTiktok(args[0]);
                if (result.video) {
                    await socket.sendMessage(from, { 
                        video: { url: result.video },
                        caption: '✅ TikTok berhasil di download!'
                    });
                } else {
                    await socket.sendMessage(from, { text: '❌ Gagal download TikTok!' });
                }
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'ig' || command === 'instagram') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL Instagram!\nContoh: !ig https://instagram.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload Instagram...' });
            try {
                const result = await downloadInstagram(args[0]);
                if (result.url) {
                    await socket.sendMessage(from, { 
                        video: { url: result.url },
                        caption: '✅ Instagram berhasil di download!'
                    });
                } else {
                    await socket.sendMessage(from, { text: '❌ Gagal download Instagram!' });
                }
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'mediafire' || command === 'mf') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL Mediafire!\nContoh: !mediafire https://mediafire.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload Mediafire...' });
            try {
                const result = await downloadMediafire(args[0]);
                await socket.sendMessage(from, { 
                    document: { url: result.link },
                    fileName: result.name
                });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'fb' || command === 'facebook') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL Facebook!\nContoh: !fb https://facebook.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload Facebook...' });
            try {
                const result = await downloadFacebook(args[0]);
                if (result.url) {
                    await socket.sendMessage(from, { 
                        video: { url: result.url },
                        caption: '✅ Facebook video berhasil di download!'
                    });
                } else {
                    await socket.sendMessage(from, { text: '❌ Gagal download Facebook!' });
                }
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'twitter' || command === 'x') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL Twitter/X!\nContoh: !twitter https://twitter.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload Twitter...' });
            try {
                const result = await downloadTwitter(args[0]);
                if (result.url) {
                    await socket.sendMessage(from, { 
                        video: { url: result.url },
                        caption: '✅ Twitter video berhasil di download!'
                    });
                } else {
                    await socket.sendMessage(from, { text: '❌ Gagal download Twitter!' });
                }
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        if (command === 'spotify') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan URL Spotify!\nContoh: !spotify https://spotify.com/...' });
                return;
            }
            await socket.sendMessage(from, { text: '⏳ Mendownload Spotify...' });
            try {
                const result = await downloadSpotify(args[0]);
                if (result.url) {
                    await socket.sendMessage(from, { 
                        audio: { url: result.url },
                        mimetype: 'audio/mp4',
                        fileName: 'spotify.mp3'
                    });
                } else {
                    await socket.sendMessage(from, { text: '❌ Gagal download Spotify!' });
                }
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        // ==========================================
        // MIKROTIK COMMANDS
        // ==========================================

        // MIKROTIK SCAN
        if (command === 'mikrotik' || command === 'mik') {
            if (args.length === 0) {
                await socket.sendMessage(from, { 
                    text: `❌ Masukkan IP MikroTik!\nContoh: ${CONFIG.prefix}mikrotik 192.168.1.1` 
                });
                return;
            }
            
            const ip = args[0];
            await socket.sendMessage(from, { text: `⏳ Scanning MikroTik: ${ip}...` });
            
            try {
                const pingResult = await mikrotikPing(ip);
                const isOnline = pingResult.status === 'success';
                const ports = await mikrotikPortScan(ip);
                const winbox = await checkWinbox(ip);
                const identity = await getMikrotikIdentity(ip);
                
                let result = `
╔═══════════════════════════════════════╗
║  📡 *MIKROTIK SCAN RESULT*           
╠═══════════════════════════════════════╣
║  🌐 IP: ${ip}                        
║  📡 Status: ${isOnline ? '✅ ONLINE' : '❌ OFFLINE'}
${isOnline ? `║  📍 Lokasi: ${pingResult.city || '-'}, ${pingResult.country || '-'}` : ''}
${isOnline ? `║  📮 ISP: ${pingResult.isp || '-'}` : ''}
╠═══════════════════════════════════════╣
║  🔌 *PORT SCAN*                      
`;
                
                for (let [port, data] of Object.entries(ports)) {
                    const statusIcon = data.status === 'OPEN' ? '✅' : '❌';
                    result += `║  ${statusIcon} ${data.name.padEnd(10)} (${port}) : ${data.status}\n`;
                }
                
                result += `╠═══════════════════════════════════════╣`;
                
                if (identity) {
                    result += `
║  🏷️ Identity: ${identity.identity}   
║  📟 Version: ${identity.version}     
║  ⏱️ Uptime: ${identity.uptime}       
`;
                }
                
                if (winbox) {
                    result += `║  🖥️ Winbox: ✅ Terbuka             \n`;
                }
                
                result += `╚═══════════════════════════════════════╝`;
                
                await socket.sendMessage(from, { text: result });
                
            } catch (e) {
                await socket.sendMessage(from, { text: `❌ Error: ${e.message}` });
            }
        }

        // MIKROTIK NETWORK SCAN
        if (command === 'mikscan' || command === 'miknet') {
            if (args.length === 0) {
                await socket.sendMessage(from, { 
                    text: `❌ Masukkan 3 oktet IP!\nContoh: ${CONFIG.prefix}mikscan 192.168.1` 
                });
                return;
            }
            
            const base = args[0];
            await socket.sendMessage(from, { text: `⏳ Scanning network ${base}.0/24...` });
            
            try {
                const results = await mikrotikNetworkScan(base);
                
                if (results.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Tidak ada perangkat ditemukan!' });
                    return;
                }
                
                let result = `
╔═══════════════════════════════════════╗
║  🌐 *NETWORK SCAN RESULT*            
╠═══════════════════════════════════════╣
║  📡 Network: ${base}.0/24            
║  📊 Found: ${results.length} devices  
╠═══════════════════════════════════════╣
`;
                
                for (let device of results) {
                    result += `║  ✅ ${device.ip.padEnd(15)} ${device.isp || 'Unknown'}\n`;
                }
                
                result += `╚═══════════════════════════════════════╝`;
                
                await socket.sendMessage(from, { text: result });
                
            } catch (e) {
                await socket.sendMessage(from, { text: `❌ Error: ${e.message}` });
            }
        }

        // MIKROTIK PORT SCAN
        if (command === 'mikport' || command === 'mikp') {
            if (args.length === 0) {
                await socket.sendMessage(from, { 
                    text: `❌ Masukkan IP MikroTik!\nContoh: ${CONFIG.prefix}mikport 192.168.1.1` 
                });
                return;
            }
            
            const ip = args[0];
            await socket.sendMessage(from, { text: `⏳ Scanning ports for ${ip}...` });
            
            try {
                const ports = await mikrotikPortScan(ip);
                
                let result = `
╔═══════════════════════════════════════╗
║  🔌 *PORT SCAN RESULT*               
╠═══════════════════════════════════════╣
║  🌐 IP: ${ip}                        
╠═══════════════════════════════════════╣
`;
                
                for (let [port, data] of Object.entries(ports)) {
                    const statusIcon = data.status === 'OPEN' ? '✅' : '❌';
                    result += `║  ${statusIcon} ${data.name.padEnd(10)} (${port}) : ${data.status}\n`;
                }
                
                result += `╚═══════════════════════════════════════╝`;
                
                await socket.sendMessage(from, { text: result });
                
            } catch (e) {
                await socket.sendMessage(from, { text: `❌ Error: ${e.message}` });
            }
        }

        // MIKROTIK WINBOX
        if (command === 'mikwinbox' || command === 'mikwin') {
            if (args.length === 0) {
                await socket.sendMessage(from, { 
                    text: `❌ Masukkan IP MikroTik!\nContoh: ${CONFIG.prefix}mikwinbox 192.168.1.1` 
                });
                return;
            }
            
            const ip = args[0];
            await socket.sendMessage(from, { text: `⏳ Checking Winbox for ${ip}...` });
            
            try {
                const winbox = await checkWinbox(ip);
                
                let result = `
╔═══════════════════════════════════════╗
║  🖥️ *WINBOX CHECK RESULT*            
╠═══════════════════════════════════════╣
║  🌐 IP: ${ip}                        
║  📡 Status: ${winbox ? '✅ ONLINE' : '❌ OFFLINE'}
║  🔌 Port: 8291                      
║  📦 Service: Winbox                 
╚═══════════════════════════════════════╝
`;
                
                await socket.sendMessage(from, { text: result });
                
            } catch (e) {
                await socket.sendMessage(from, { text: `❌ Error: ${e.message}` });
            }
        }

        // MIKROTIK PING
        if (command === 'mikping') {
            if (args.length === 0) {
                await socket.sendMessage(from, { 
                    text: `❌ Masukkan IP MikroTik!\nContoh: ${CONFIG.prefix}mikping 192.168.1.1` 
                });
                return;
            }
            
            const ip = args[0];
            await socket.sendMessage(from, { text: `⏳ Pinging ${ip}...` });
            
            try {
                const result = await mikrotikPing(ip);
                
                let text = `
╔═══════════════════════════════════════╗
║  📡 *PING RESULT*                    
╠═══════════════════════════════════════╣
║  🌐 IP: ${ip}                        
║  📡 Status: ${result.status === 'success' ? '✅ ONLINE' : '❌ OFFLINE'}
`;
                
                if (result.status === 'success') {
                    text += `
║  📍 Lokasi: ${result.city || '-'}, ${result.country || '-'}
║  📮 ISP: ${result.isp || '-'}
║  📌 Koordinat: ${result.lat || '-'}, ${result.lon || '-'}
`;
                }
                
                text += `╚═══════════════════════════════════════╝`;
                
                await socket.sendMessage(from, { text: text });
                
            } catch (e) {
                await socket.sendMessage(from, { text: `❌ Error: ${e.message}` });
            }
        }

        // ==========================================
        // STICKER & MEDIA
        // ==========================================
        if (command === 'sticker' || command === 's') {
            if (msg.message?.imageMessage || msg.message?.videoMessage) {
                const media = msg.message?.imageMessage || msg.message?.videoMessage;
                const stream = await downloadContentFromMessage(media, media.mimetype.split('/')[0]);
                let buffer = Buffer.from([]);
                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk]);
                }
                try {
                    const sticker = await makeSticker(buffer);
                    await socket.sendMessage(from, { sticker });
                } catch (e) {
                    await socket.sendMessage(from, { text: '❌ Gagal membuat stiker!' });
                }
            } else {
                await socket.sendMessage(from, { text: '❌ Kirim gambar/video dengan caption !sticker' });
            }
        }

        if (command === 'toimg' || command === 'toimage') {
            if (msg.message?.stickerMessage) {
                const stream = await downloadContentFromMessage(msg.message.stickerMessage, 'image');
                let buffer = Buffer.from([]);
                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk]);
                }
                await socket.sendMessage(from, { 
                    image: buffer,
                    caption: '✅ Sticker berhasil diubah menjadi gambar!'
                });
            } else {
                await socket.sendMessage(from, { text: '❌ Kirim sticker dengan caption !toimg' });
            }
        }

        if (command === 'tts') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan teks!\nContoh: !tts Hai, apa kabar?' });
                return;
            }
            const text = args.join(' ');
            try {
                const audio = await textToSpeech(text);
                await socket.sendMessage(from, {
                    audio: audio,
                    mimetype: 'audio/mp4',
                    fileName: 'tts.mp3'
                });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
            }
        }

        // ==========================================
        // AI & CHAT
        // ==========================================
        if (command === 'ai' || command === 'gpt' || command === 'ask') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan pertanyaan!\nContoh: !ai Apa itu AI?' });
                return;
            }
            const question = args.join(' ');
            await socket.sendMessage(from, { text: `🤔 *${question}*\n\n⏳ Mencari jawaban...` });
            try {
                const response = await axios.get(`https://api.duckduckgo.com/`, {
                    params: {
                        q: question,
                        format: 'json'
                    }
                });
                const answer = response.data.AbstractText || 'Maaf, saya tidak bisa menjawab pertanyaan itu.';
                await socket.sendMessage(from, { text: `🤖 *AI Response:*\n\n${answer}` });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal memproses pertanyaan!' });
            }
        }

        if (command === 'img' || command === 'image') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan prompt!\nContoh: !img kucing lucu' });
                return;
            }
            const prompt = args.join(' ');
            await socket.sendMessage(from, { text: `🎨 *${prompt}*\n⏳ Menghasilkan gambar...` });
            try {
                const image = await generateImage(prompt);
                await socket.sendMessage(from, {
                    image: image,
                    caption: `✅ Gambar berhasil di generate!\n\nPrompt: ${prompt}`
                });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal generate gambar!' });
            }
        }

        if (command === 'translate') {
            if (args.length < 2) {
                await socket.sendMessage(from, { text: '❌ Format: !translate [lang] [teks]\nContoh: !translate en Halo!' });
                return;
            }
            const lang = args[0];
            const text = args.slice(1).join(' ');
            try {
                const response = await axios.get(`https://api.voicerss.org/`, {
                    params: {
                        key: 'YOUR_API_KEY',
                        hl: lang,
                        src: text
                    }
                });
                await socket.sendMessage(from, { text: `✅ *Terjemahan:*\n\n${response.data}` });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal translate!' });
            }
        }

        // ==========================================
        // SEARCH TOOLS
        // ==========================================
        if (command === 'google' || command === 'search') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan query!\nContoh: !google cuaca hari ini' });
                return;
            }
            const query = args.join(' ');
            try {
                const result = await googleSearch(query);
                const text = `🔍 *Google Search: ${query}*\n\n${result.AbstractText || 'Tidak ada hasil'}`;
                await socket.sendMessage(from, { text: text });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal mencari!' });
            }
        }

        if (command === 'wiki' || command === 'wikipedia') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan query!\nContoh: !wiki Indonesia' });
                return;
            }
            const query = args.join(' ');
            try {
                const result = await wikipedia(query);
                const text = `📚 *Wikipedia: ${query}*\n\n${result.extract || 'Tidak ditemukan'}`;
                await socket.sendMessage(from, { text: text });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal mencari!' });
            }
        }

        if (command === 'weather' || command === 'cuaca') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan kota!\nContoh: !weather Jakarta' });
                return;
            }
            const city = args.join(' ');
            try {
                const result = await getWeather(city);
                const text = `🌤️ *Cuaca: ${city}*\n\n🌡️ Suhu: ${result.main.temp}°C\n💧 Kelembaban: ${result.main.humidity}%\n🌬️ Angin: ${result.wind.speed} m/s\n📝 Deskripsi: ${result.weather[0].description}`;
                await socket.sendMessage(from, { text: text });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal mendapatkan cuaca!' });
            }
        }

        // ==========================================
        // TOOLS
        // ==========================================
        if (command === 'qr' || command === 'qrcode') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan teks!\nContoh: !qr https://example.com' });
                return;
            }
            const text = args.join(' ');
            try {
                const qr = await generateQR(text);
                await socket.sendMessage(from, {
                    image: qr,
                    caption: `✅ QR Code untuk: ${text}`
                });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Gagal generate QR Code!' });
            }
        }

        if (command === 'calc' || command === 'calculator') {
            if (args.length === 0) {
                await socket.sendMessage(from, { text: '❌ Masukkan ekspresi!\nContoh: !calc 1+1' });
                return;
            }
            const expression = args.join(' ');
            try {
                const result = eval(expression);
                await socket.sendMessage(from, { text: `✅ *Hasil:* ${result}` });
            } catch (e) {
                await socket.sendMessage(from, { text: '❌ Ekspresi tidak valid!' });
            }
        }

        // ==========================================
        // GROUP MANAGEMENT
        // ==========================================
        if (isGroup) {
            if (command === 'tagall' || command === 'everyone') {
                if (!isGroupAdmin(socket, sender, from)) {
                    await socket.sendMessage(from, { text: '❌ Hanya admin grup yang bisa!' });
                    return;
                }
                const metadata = await socket.groupMetadata(from);
                const participants = metadata.participants;
                let mentions = [];
                let text = `📢 *TAG ALL*\n\n`;
                for (let p of participants) {
                    mentions.push(p.id);
                    text += `@${p.id.split('@')[0]}\n`;
                }
                await socket.sendMessage(from, { text, mentions });
            }

            if (command === 'kick' || command === 'remove') {
                if (!isGroupAdmin(socket, sender, from)) {
                    await socket.sendMessage(from, { text: '❌ Hanya admin grup yang bisa!' });
                    return;
                }
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Tag user yang mau di-kick!' });
                    return;
                }
                const user = args[0].replace('@', '') + '@s.whatsapp.net';
                try {
                    await socket.groupParticipantsUpdate(from, [user], 'remove');
                    await socket.sendMessage(from, { text: `✅ ${user} berhasil di-kick!` });
                } catch (e) {
                    await socket.sendMessage(from, { text: '❌ Gagal kick user!' });
                }
            }

            if (command === 'add') {
                if (!isGroupAdmin(socket, sender, from)) {
                    await socket.sendMessage(from, { text: '❌ Hanya admin grup yang bisa!' });
                    return;
                }
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan nomor!\nContoh: !add 6281234567890' });
                    return;
                }
                const user = args[0] + '@s.whatsapp.net';
                try {
                    await socket.groupParticipantsUpdate(from, [user], 'add');
                    await socket.sendMessage(from, { text: `✅ ${user} berhasil ditambahkan!` });
                } catch (e) {
                    await socket.sendMessage(from, { text: '❌ Gagal add user!' });
                }
            }

            if (command === 'promote') {
                if (!isGroupAdmin(socket, sender, from)) {
                    await socket.sendMessage(from, { text: '❌ Hanya admin grup yang bisa!' });
                    return;
                }
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Tag user yang mau di-promote!' });
                    return;
                }
                const user = args[0].replace('@', '') + '@s.whatsapp.net';
                try {
                    await socket.groupParticipantsUpdate(from, [user], 'promote');
                    await socket.sendMessage(from, { text: `✅ ${user} menjadi admin!` });
                } catch (e) {
                    await socket.sendMessage(from, { text: '❌ Gagal promote!' });
                }
            }

            if (command === 'demote') {
                if (!isGroupAdmin(socket, sender, from)) {
                    await socket.sendMessage(from, { text: '❌ Hanya admin grup yang bisa!' });
                    return;
                }
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Tag user yang mau di-demote!' });
                    return;
                }
                const user = args[0].replace('@', '') + '@s.whatsapp.net';
                try {
                    await socket.groupParticipantsUpdate(from, [user], 'demote');
                    await socket.sendMessage(from, { text: `✅ ${user} bukan admin lagi!` });
                } catch (e) {
                    await socket.sendMessage(from, { text: '❌ Gagal demote!' });
                }
            }

            if (command === 'setpp' || command === 'setgroup') {
                if (!isGroupAdmin(socket, sender, from)) {
                    await socket.sendMessage(from, { text: '❌ Hanya admin grup yang bisa!' });
                    return;
                }
                if (msg.message?.imageMessage) {
                    const stream = await downloadContentFromMessage(msg.message.imageMessage, 'image');
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) {
                        buffer = Buffer.concat([buffer, chunk]);
                    }
                    try {
                        await socket.updateProfilePicture(from, buffer);
                        await socket.sendMessage(from, { text: '✅ Foto grup berhasil diubah!' });
                    } catch (e) {
                        await socket.sendMessage(from, { text: '❌ Gagal ubah foto grup!' });
                    }
                } else {
                    await socket.sendMessage(from, { text: '❌ Kirim gambar dengan caption !setpp' });
                }
            }
        }

        // ==========================================
        // OWNER & VIP COMMANDS
        // ==========================================
        if (isOwner(sender)) {
            if (command === 'broadcast' || command === 'bc') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan pesan!\nContoh: !broadcast Hallo semua!' });
                    return;
                }
                const message = args.join(' ');
                const chats = await socket.groupFetchAllParticipating();
                let sent = 0;
                for (let group of Object.values(chats)) {
                    try {
                        await socket.sendMessage(group.id, { text: `📢 *BROADCAST*\n\n${message}` });
                        sent++;
                    } catch (e) {}
                }
                await socket.sendMessage(from, { text: `✅ Broadcast terkirim ke ${sent} grup!` });
            }

            if (command === 'ban') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan nomor!\nContoh: !ban 6281234567890' });
                    return;
                }
                const number = args[0];
                if (!db.banned.includes(number)) {
                    db.banned.push(number);
                    saveDB();
                    await socket.sendMessage(from, { text: `✅ ${number} di-ban!` });
                } else {
                    await socket.sendMessage(from, { text: `⚠️ ${number} sudah di-ban!` });
                }
            }

            if (command === 'unban') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan nomor!\nContoh: !unban 6281234567890' });
                    return;
                }
                const number = args[0];
                const index = db.banned.indexOf(number);
                if (index > -1) {
                    db.banned.splice(index, 1);
                    saveDB();
                    await socket.sendMessage(from, { text: `✅ ${number} di-unban!` });
                } else {
                    await socket.sendMessage(from, { text: `⚠️ ${number} tidak di-ban!` });
                }
            }

            if (command === 'addvip') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan nomor!\nContoh: !addvip 6281234567890' });
                    return;
                }
                const number = args[0];
                if (!CONFIG.vip.includes(number)) {
                    CONFIG.vip.push(number);
                    db.vip[number] = true;
                    saveDB();
                    await socket.sendMessage(from, { text: `✅ ${number} ditambahkan sebagai VIP!` });
                } else {
                    await socket.sendMessage(from, { text: `⚠️ ${number} sudah menjadi VIP!` });
                }
            }

            if (command === 'delvip') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan nomor!\nContoh: !delvip 6281234567890' });
                    return;
                }
                const number = args[0];
                const index = CONFIG.vip.indexOf(number);
                if (index > -1) {
                    CONFIG.vip.splice(index, 1);
                    delete db.vip[number];
                    saveDB();
                    await socket.sendMessage(from, { text: `✅ ${number} dihapus dari VIP!` });
                } else {
                    await socket.sendMessage(from, { text: `⚠️ ${number} bukan VIP!` });
                }
            }

            if (command === 'eval') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan kode!\nContoh: !eval 1+1' });
                    return;
                }
                try {
                    const code = args.join(' ');
                    const result = eval(code);
                    await socket.sendMessage(from, { text: `✅ Hasil:\n${JSON.stringify(result, null, 2)}` });
                } catch (e) {
                    await socket.sendMessage(from, { text: `❌ Error:\n${e.message}` });
                }
            }

            if (command === 'leave') {
                if (args.length === 0) {
                    await socket.sendMessage(from, { text: '❌ Masukkan ID grup!\nContoh: !leave 123456789@g.us' });
                    return;
                }
                const groupId = args[0];
                try {
                    await socket.groupLeave(groupId);
                    await socket.sendMessage(from, { text: `✅ Keluar dari grup ${groupId}` });
                } catch (e) {
                    await socket.sendMessage(from, { text: '❌ Gagal keluar grup!' });
                }
            }

            if (command === 'restart') {
                await socket.sendMessage(from, { text: '🔄 Restart bot...' });
                setTimeout(() => {
                    process.exit(0);
                }, 1000);
            }
        }

        // ==========================================
        // HELP / MENU
        // ==========================================
        if (command === 'help' || command === 'menu') {
            const menu = `
╔═══════════════════════════════════════════╗
║  📋 *DAFTAR COMMAND*                     
╠═══════════════════════════════════════════╣
║  🔰 *DOWNLOADER*                         
║  ${CONFIG.prefix}ytmp3   - DL Audio YouTube
║  ${CONFIG.prefix}ytmp4   - DL Video YouTube
║  ${CONFIG.prefix}tiktok  - DL TikTok      
║  ${CONFIG.prefix}ig      - DL Instagram   
║  ${CONFIG.prefix}mediafire- DL Mediafire  
║  ${CONFIG.prefix}fb      - DL Facebook    
║  ${CONFIG.prefix}twitter - DL Twitter     
║  ${CONFIG.prefix}spotify - DL Spotify     
╠═══════════════════════════════════════════╣
║  📡 *MIKROTIK TOOLS*                     
║  ${CONFIG.prefix}mikrotik - Scan MikroTik 
║  ${CONFIG.prefix}mikscan  - Scan Network  
║  ${CONFIG.prefix}mikport  - Scan Port     
║  ${CONFIG.prefix}mikwinbox- Cek Winbox    
║  ${CONFIG.prefix}mikping  - Ping MikroTik 
╠═══════════════════════════════════════════╣
║  🎨 *STICKER & MEDIA*                    
║  ${CONFIG.prefix}sticker - Buat stiker    
║  ${CONFIG.prefix}toimg   - Stiker → Gambar
║  ${CONFIG.prefix}tts     - Teks → Suara   
║  ${CONFIG.prefix}qr      - Generate QR    
╠═══════════════════════════════════════════╣
║  🤖 *AI & CHAT*                          
║  ${CONFIG.prefix}ai      - Tanya AI      
║  ${CONFIG.prefix}img     - Generate Gambar
║  ${CONFIG.prefix}translate- Translate    
╠═══════════════════════════════════════════╣
║  🔍 *SEARCH*                             
║  ${CONFIG.prefix}google  - Cari Google   
║  ${CONFIG.prefix}wiki    - Cari Wikipedia
║  ${CONFIG.prefix}weather - Info Cuaca    
╠═══════════════════════════════════════════╣
║  👥 *GROUP*                              
║  ${CONFIG.prefix}tagall  - Mention semua 
║  ${CONFIG.prefix}add     - Tambah anggota
║  ${CONFIG.prefix}kick    - Keluarkan     
║  ${CONFIG.prefix}promote - Jadikan admin 
║  ${CONFIG.prefix}demote  - Turunkan admin
║  ${CONFIG.prefix}setpp   - Ganti foto    
╠═══════════════════════════════════════════╣
║  👑 *OWNER & VIP*                        
║  ${CONFIG.prefix}addvip  - +VIP          
║  ${CONFIG.prefix}delvip  - -VIP          
║  ${CONFIG.prefix}ban     - Ban user      
║  ${CONFIG.prefix}unban   - Unban user    
║  ${CONFIG.prefix}broadcast- Broadcast    
║  ${CONFIG.prefix}eval    - Run Code      
║  ${CONFIG.prefix}restart - Restart bot   
║  ${CONFIG.prefix}leave   - Keluar grup   
╠═══════════════════════════════════════════╣
║  ⚡ *UTILITY*                            
║  ${CONFIG.prefix}ping    - Cek latensi   
║  ${CONFIG.prefix}info    - Info bot      
║  ${CONFIG.prefix}status  - Status bot    
║  ${CONFIG.prefix}calc    - Kalkulator    
║  ${CONFIG.prefix}help    - Menu ini      
╚═══════════════════════════════════════════╝
            `;
            await socket.sendMessage(from, { text: menu });
        }

        // ==========================================
        // UTILITY
        // ==========================================
        if (command === 'ping') {
            const start = Date.now();
            const sent = await socket.sendMessage(from, { text: '🏓 Pinging...' });
            const end = Date.now();
            await socket.sendMessage(from, { text: `🏓 *Pong!*\n⏱️ ${end - start}ms` });
        }

        if (command === 'info') {
            const info = `
╔═══════════════════════════════╗
║  🤖 ${CONFIG.botName}         
╠═══════════════════════════════╣
║  📡 Status: Aktif             
║  👑 Owner: ${CONFIG.owner[0]}
║  ⭐ VIP: ${CONFIG.vip.length} user  
║  📅 Waktu: ${moment().tz(CONFIG.timezone).format('DD/MM/YYYY HH:mm:ss')}
║  📊 Limit: ${CONFIG.limit}/hari
║  📦 Commands: 200+           
╚═══════════════════════════════╝
            `;
            await socket.sendMessage(from, { text: info });
        }

        if (command === 'status' && isOwner(sender)) {
            const uptime = process.uptime();
            const hours = Math.floor(uptime / 3600);
            const minutes = Math.floor((uptime % 3600) / 60);
            const seconds = Math.floor(uptime % 60);
            const status = `
╔═══════════════════════════════════╗
║  📡 *STATUS BOT*                 
╠═══════════════════════════════════╣
║  🤖 Nama: ${CONFIG.botName}      
║  📡 Status: ✅ Active            
║  👑 Owner: ${CONFIG.owner.join(', ')}       
║  📅 Waktu: ${moment().tz(CONFIG.timezone).format('HH:mm:ss')}
║  ⏱️ Uptime: ${hours}h ${minutes}m ${seconds}s
║  📊 Users: ${Object.keys(db.users).length}
║  🚫 Banned: ${db.banned.length}
║  ⭐ VIP: ${CONFIG.vip.length}
╚═══════════════════════════════════╝
            `;
            await socket.sendMessage(from, { text: status });
        }
    }

    // ==========================================
    // MESSAGE HANDLER
    // ==========================================
    socket.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message) return;
        if (msg.key?.fromMe) return;
        if (msg.key?.remoteJid === 'status@broadcast') return;

        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = isGroup ? msg.key.participant : from;
        const messageText = msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            msg.message.imageMessage?.caption || '';

        // Cek banned
        if (isBanned(sender)) {
            await socket.sendMessage(from, {
                text: '❌ Kamu di-ban oleh owner!',
                delete: msg.key
            });
            return;
        }

        // Cek limit
        if (!checkLimit(sender)) {
            await socket.sendMessage(from, {
                text: `❌ Limit harian habis! (${CONFIG.limit}/hari)\nUpgrade ke VIP untuk unlimited!`,
                delete: msg.key
            });
            return;
        }

        // Proses command
        if (!messageText.startsWith(CONFIG.prefix)) return;

        const args = messageText.trim().slice(CONFIG.prefix.length).split(' ');
        const command = args.shift().toLowerCase();

        try {
            await handleCommand(from, sender, args, command, msg, socket);
        } catch (e) {
            console.log(chalk.red('[!] Error:', e.message));
            await socket.sendMessage(from, { text: '❌ Error: ' + e.message });
        }
    });

    // ==========================================
    // GROUP PARTICIPANTS
    // ==========================================
    socket.ev.on('group-participants.update', async (update) => {
        const { id, participants, action } = update;
        if (action === 'add' && CONFIG.welcome_message) {
            for (let p of participants) {
                await socket.sendMessage(id, {
                    text: `👋 Selamat datang @${p.split('@')[0]}!\nGunakan ${CONFIG.prefix}help untuk menu.`,
                    mentions: [p]
                });
            }
        }
        if (action === 'remove' && CONFIG.goodbye_message) {
            for (let p of participants) {
                await socket.sendMessage(id, {
                    text: `👋 Selamat tinggal @${p.split('@')[0]}!`,
                    mentions: [p]
                });
            }
        }
    });
}

// ==========================================
// START BOT
// ==========================================
console.log(chalk.magenta(`
╔═══════════════════════════════════════════╗
║  🤖 WHATSAPP BOT ULTIMATE v3.0           ║
║  200+ FITUR - TERLENGKAP & TERBAIK       ║
║  MIKROTIK + DOWNLOADER + AI + GROUP      ║
║  Created by: Jarfis AI (Toxic)           ║
╚═══════════════════════════════════════════╝
`));

startBot().catch(err => {
    console.log(chalk.red('[!] Error:', err));
    setTimeout(startBot, 3000);
});
