const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

let workers = [];
let simParams = { gravity: 1.0, speed: 1.0 };
let activeSim = 'none'; // 'galaxy', 'protein', or 'vision'

// --- SIMULATION STATE ---
let particles = []; 

io.on('connection', (socket) => {
    console.log('Device connected:', socket.id);

    // 1. Send current status immediately
    socket.emit('worker_update', workers.length);
    socket.emit('params_update', simParams);

    // 2. Identify Device Type
    socket.on('register', (type) => {
        if (type === 'worker') {
            workers.push(socket.id);
            io.emit('worker_update', workers.length); // UPDATE COUNTER ON ALL SCREENS
            console.log(`Worker joined. Total: ${workers.length}`);
        }
    });

    // 3. Handle Gravity/Speed Changes (FIXED)
    socket.on('update_params', (newParams) => {
        simParams = { ...simParams, ...newParams };
        io.emit('params_update', simParams); // Broadcast to phones
    });

    // 4. Handle Simulation Triggers
    socket.on('start_simulation', (type) => {
        activeSim = type;
        initSimulation(type);
    });
    
    // 5. God Mode Listener
    socket.on('force_discovery', (data) => {
        io.emit('target_located', data);
    });

    socket.on('disconnect', () => {
        workers = workers.filter(id => id !== socket.id);
        io.emit('worker_update', workers.length);
    });
});

// --- PHYSICS ENGINE ---
function initSimulation(type) {
    particles = [];
    if (type === 'galaxy') {
        // SCALING LOGIC: 50 stars per phone
        const count = Math.max(50, workers.length * 50); 
        for(let i=0; i<count; i++) {
            particles.push({
                x: (Math.random() - 0.5) * 4,
                y: (Math.random() - 0.5) * 4,
                angle: Math.random() * Math.PI * 2,
                radius: Math.random() * 2 + 0.5 * i/10 // Spiral distribution
            });
        }
    } else if (type === 'protein') {
        // SCALING LOGIC: 10 segments per phone
        const count = Math.max(20, workers.length * 10);
        for(let i=0; i<count; i++) {
            particles.push({ x: i * 0.1, y: 0 }); // Straight line initially
        }
    }
}

// Global Loop (30 FPS)
setInterval(() => {
    if (activeSim === 'galaxy') {
        // Rotate Galaxy based on Gravity
        particles.forEach(p => {
            const speed = simParams.speed * 0.05;
            const grav = simParams.gravity; // Gravity pulls them tighter or looser
            
            p.angle += speed;
            // Simple orbital math
            p.x = Math.cos(p.angle) * p.radius * (1/grav); 
            p.y = Math.sin(p.angle) * p.radius * (1/grav);
        });
        io.emit('render_update', { type: 'galaxy', payload: particles });

    } else if (activeSim === 'protein') {
        // Wiggle DNA based on Speed
        const time = Date.now() / 1000;
        let chain = { x: 0, y: 0 }; // Just send the "Head" for simple demo or full array
        // For the visualizer, let's just send a single "folding" point to keep it fast
        chain.x = Math.sin(time * simParams.speed) * 2;
        chain.y = Math.cos(time * simParams.speed * simParams.gravity) * 2;
        io.emit('render_update', { type: 'protein', payload: chain });
    }
}, 33);

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`BIO-NEXUS Server running on port ${PORT}`);
});