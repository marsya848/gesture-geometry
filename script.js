const videoElement = document.getElementById('webcam');
const canvasElement = document.getElementById('ar-canvas');
const ctx = canvasElement.getContext('2d');
const fingerBadge = document.getElementById('finger-badge');

videoElement.addEventListener('loadedmetadata', () => {
    canvasElement.width = videoElement.videoWidth;
    canvasElement.height = videoElement.videoHeight;
});

// ==========================================
// KONFIGURASI ANIMASI MORPHING & VOICE
// ==========================================
const TOTAL_POINTS = 60; // Jumlah titik untuk kalkulasi morphing garis
let currentPoints = [];  // Menyimpan posisi titik saat ini di layar
let targetPoints = [];   // Menyimpan posisi titik tujuan bentuk baru
const MORPH_SPEED = 0.14; // Kecepatan transisi bentuk (organik & responsif)
let lastSpokenShape = 0; // Mengunci agar suara tidak spamming/berulang-ulang

// Menginisialisasi titik awal di tengah layar sebelum kamera mendeteksi tangan
for (let i = 0; i < TOTAL_POINTS; i++) {
    currentPoints.push({ x: 320, y: 240 });
    targetPoints.push({ x: 320, y: 240 });
}

// Data Teks Matematika Klasik
const geometryData = {
    1: { title: "LINGKARAN", formula: "Luas = π × r²", formula2: "Keliling = 2 × π × r", desc: "Satu sisi melengkung kontinu." },
    2: { title: "PERSEGI PANJANG", formula: "Luas = p × l", formula2: "Keliling = 2 × (p + l)", desc: "Dua pasang sisi sejajar sama panjang." },
    3: { title: "SEGITIGA", formula: "Luas = ½ × a × t", formula2: "Keliling = s1 + s2 + s3", desc: "Tiga sisi dengan total sudut 180°." },
    4: { title: "PERSEGI", formula: "Luas = s × s", formula2: "Keliling = 4 × s", desc: "Empat sisi sama panjang, sudut siku-siku." },
    5: { title: "PENTAGON", formula: "Luas = 1.72 × s²", formula2: "Keliling = 5 × s", desc: "Segi lima beraturan dengan sudut dalam 540°." }
};

// Fungsi matematika untuk menghitung koordinat target berdasarkan tipe bentuk
function calculateTargetPoints(shapeType, cx, cy) {
    let pts = [];
    if (shapeType === 1) {
        const radius = 65;
        for (let i = 0; i < TOTAL_POINTS; i++) {
            let angle = (i / TOTAL_POINTS) * Math.PI * 2;
            pts.push({ x: cx + Math.cos(angle) * radius, y: cy - 40 + Math.sin(angle) * radius });
        }
    } 
    else if (shapeType === 2) {
        const w = 170, h = 95;
        const xStart = cx - w/2, yStart = cy - 45 - h/2;
        for (let i = 0; i < TOTAL_POINTS; i++) {
            let percent = i / TOTAL_POINTS;
            let x, y;
            if (percent < 0.3) { x = xStart + (percent / 0.3) * w; y = yStart; }
            else if (percent < 0.5) { x = xStart + w; y = yStart + ((percent - 0.3) / 0.2) * h; }
            else if (percent < 0.8) { x = xStart + w - ((percent - 0.5) / 0.3) * w; y = yStart + h; }
            else { x = xStart; y = yStart + h - ((percent - 0.8) / 0.2) * h; }
            pts.push({ x, y });
        }
    } 
    else if (shapeType === 3) {
        const base = 150, h = 115;
        const p1 = { x: cx, y: cy - 45 - h/2 };
        const p2 = { x: cx - base/2, y: cy - 45 + h/2 };
        const p3 = { x: cx + base/2, y: cy - 45 + h/2 };
        for (let i = 0; i < TOTAL_POINTS; i++) {
            let percent = i / TOTAL_POINTS;
            let x, y;
            if (percent < 0.33) { let t = percent / 0.33; x = p1.x + (p2.x - p1.x) * t; y = p1.y + (p2.y - p1.y) * t; }
            else if (percent < 0.66) { let t = (percent - 0.33) / 0.33; x = p2.x + (p3.x - p2.x) * t; y = p2.y + (p3.y - p2.y) * t; }
            else { let t = (percent - 0.66) / 0.34; x = p3.x + (p1.x - p3.x) * t; y = p3.y + (p1.y - p3.y) * t; }
            pts.push({ x, y });
        }
    } 
    else if (shapeType === 4) {
        const s = 115;
        const xStart = cx - s/2, yStart = cy - 45 - s/2;
        for (let i = 0; i < TOTAL_POINTS; i++) {
            let percent = i / TOTAL_POINTS;
            let x, y;
            if (percent < 0.25) { x = xStart + (percent / 0.25) * s; y = yStart; }
            else if (percent < 0.55) { x = xStart + s; y = yStart + ((percent - 0.25) / 0.3) * s; }
            else if (percent < 0.8) { x = xStart + s - ((percent - 0.55) / 0.25) * s; y = yStart + s; }
            else { x = xStart; y = yStart + s - ((percent - 0.8) / 0.2) * s; }
            pts.push({ x, y });
        }
    } 
    else if (shapeType === 5) {
        const radius = 70;
        for (let i = 0; i < TOTAL_POINTS; i++) {
            let percent = i / TOTAL_POINTS;
            let segment = Math.floor(percent * 5);
            let segmentPercent = (percent * 5) - segment;
            let angle1 = (segment * 2 * Math.PI / 5) - Math.PI/2;
            let angle2 = ((segment + 1) * 2 * Math.PI / 5) - Math.PI/2;
            let x1 = cx + Math.cos(angle1) * radius, y1 = cy - 45 + Math.sin(angle1) * radius;
            let x2 = cx + Math.cos(angle2) * radius, y2 = cy - 45 + Math.sin(angle2) * radius;
            pts.push({ x: x1 + (x2 - x1) * segmentPercent, y: y1 + (y2 - y1) * segmentPercent });
        }
    }
    return pts;
}

function onResults(results) {
    ctx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        
        // =======================================================
        // LOGIKA DETEKSI JARI BARU (LEBIH STABIL & AKURAT)
        // =======================================================
        let count = 0;

        // 1. Deteksi Ibu Jari (Thumb)
        const thumbTipX = landmarks[4].x;
        const indexFingerBaseX = landmarks[5].x;
        const handIsPinkyLeft = landmarks[17].x > landmarks[5].x; 

        if (handIsPinkyLeft) {
            if (thumbTipX < indexFingerBaseX - 0.02) count++;
        } else {
            if (thumbTipX > indexFingerBaseX + 0.02) count++;
        }

        // 2. Deteksi 4 Jari Lainnya (Multi-joint comparison dengan margin toleransi)
        const fingerTips = [8, 12, 16, 20];
        for (let i = 0; i < fingerTips.length; i++) {
            const tip = landmarks[fingerTips[i]];
            const pip = landmarks[fingerTips[i] - 2]; 
            const mcp = landmarks[fingerTips[i] - 3]; 

            if (tip.y < pip.y - 0.015 && tip.y < mcp.y) {
                count++;
            }
        }
        // =======================================================

        fingerBadge.innerText = `${count} JARI TERDETEKSI`;

        const handX = (1 - landmarks[9].x) * canvasElement.width;
        const handY = landmarks[9].y * canvasElement.height;

        if (count >= 1 && count <= 5) {
            targetPoints = calculateTargetPoints(count, handX, handY);
            
            const data = geometryData[count];
            if (data) {
                // --- KOTAK INFO ---
                ctx.fillStyle = 'rgba(15, 15, 15, 0.88)';
                ctx.strokeStyle = '#2d2d2d';
                ctx.lineWidth = 1;
                
                ctx.beginPath();
                ctx.roundRect(handX - 110, handY + 50, 220, 90, 8);
                ctx.fill(); ctx.stroke();

                ctx.fillStyle = '#ffffff'; ctx.font = '500 11px -apple-system, sans-serif'; ctx.textAlign = 'center';
                ctx.fillText(data.title, handX, handY + 70);

                ctx.fillStyle = '#e0e0e0'; ctx.font = '11px monospace';
                ctx.fillText(data.formula, handX, handY + 90);
                ctx.fillText(data.formula2, handX, handY + 104);

                ctx.fillStyle = '#777777'; ctx.font = '10px -apple-system, sans-serif';
                ctx.fillText(data.desc, handX, handY + 124);

                // --- VOICE ASSISTANT ---
                if (count !== lastSpokenShape) {
                    lastSpokenShape = count;
                    window.speechSynthesis.cancel(); 
                    let textToSpeak = `${data.title}. ${data.desc}. Rumus luasnya adalah ${data.formula.replace('=', 'sama dengan')}`;
                    let utterance = new SpeechSynthesisUtterance(textToSpeak);
                    utterance.lang = 'id-ID';
                    utterance.rate = 1.0;     
                    window.speechSynthesis.speak(utterance);
                }
            }
        } else {
            for (let i = 0; i < TOTAL_POINTS; i++) {
                targetPoints[i] = { x: handX, y: handY - 40 };
            }
            if (count === 0 && lastSpokenShape !== 0) {
                lastSpokenShape = 0;
                window.speechSynthesis.cancel(); 
            }
        }

        // --- TRACKER DETEKTOR JARI (DIWARNAI LEBIH JELAS & TEGAS) ---
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'; // Dipertegas dari 0.2 menjadi 0.75 (lebih putih solid)
        ctx.shadowBlur = 4;                           // Ditambah sedikit efek binar tipis agar kontras
        ctx.shadowColor = '#ffffff';
        for(let pt of landmarks) {
            ctx.beginPath();
            ctx.arc((1 - pt.x) * canvasElement.width, pt.y * canvasElement.height, 2.5, 0, 2*Math.PI); // Ukuran titik dinaikkan ke 2.5
            ctx.fill();
        }
        ctx.shadowBlur = 0; // Reset shadow agar tidak merembet ke objek lain
    } else {
        fingerBadge.innerText = `TANGAN TIDAK TERLIHAT`;
    }

    // --- INTERPOLASI ANIMASI BERTAHAP (MORPHING) ---
    for (let i = 0; i < TOTAL_POINTS; i++) {
        currentPoints[i].x += (targetPoints[i].x - currentPoints[i].x) * MORPH_SPEED;
        currentPoints[i].y += (targetPoints[i].y - currentPoints[i].y) * MORPH_SPEED;
    }

    // --- MENGGAMBAR GARIS GEOMETRI ---
    ctx.lineWidth = 2; 
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'; 
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)'; 

    ctx.beginPath();
    ctx.moveTo(currentPoints[0].x, currentPoints[0].y);
    for (let i = 1; i < TOTAL_POINTS; i++) {
        ctx.lineTo(currentPoints[i].x, currentPoints[i].y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
}

// Inisialisasi MediaPipe Hands
const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});
hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.55,
    minTrackingConfidence: 0.55
});
hands.onResults(onResults);

const camera = new Camera(videoElement, {
    onFrame: async () => { await hands.send({ image: videoElement }); },
    width: 640,
    height: 480
});
camera.start();