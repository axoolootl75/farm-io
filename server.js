const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

app.use(express.static(__dirname + '/public'));

const WORLD_WIDTH = 3000;
const WORLD_HEIGHT = 3000;

let players = {};
let crops = {};
let cropIdCounter = 0;

for (let i = 0; i < 300; i++) spawnCrop();

function spawnCrop() {
  let id = cropIdCounter++;
  let isRare = Math.random() < 0.05; 
  crops[id] = {
    id: id,
    x: Math.random() * (WORLD_WIDTH - 100) + 50,
    y: Math.random() * (WORLD_HEIGHT - 100) + 50,
    rare: isRare,
    value: isRare ? 15 : 5,
    pulseOffset: Math.random() * Math.PI * 2
  };
  return crops[id];
}

io.on('connection', (socket) => {
  console.log('👀 Un visiteur regarde le menu : ' + socket.id);

  socket.emit('init', { players: players, crops: crops });

  socket.on('joinGame', (data) => {
    console.log(`🚜 ${data.name} a rejoint la ferme !`);
    players[socket.id] = {
      x: Math.floor(Math.random() * WORLD_WIDTH),
      y: Math.floor(Math.random() * WORLD_HEIGHT),
      color: data.color,
      hat: data.hat,       
      trail: data.trail,   
      lang: data.lang,     // NOUVEAU : Le serveur retient la langue du joueur pour son drapeau !
      name: data.name,
      size: 35,
      score: 10,
      angle: 0,
      isBoosting: false
    };
    
    socket.emit('gameJoined', players[socket.id]);
    socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });
  });

  socket.on('playerMovement', (movementData) => {
    if (players[socket.id]) {
      players[socket.id].x = movementData.x;
      players[socket.id].y = movementData.y;
      players[socket.id].angle = movementData.angle;
      players[socket.id].score = movementData.score;
      players[socket.id].isBoosting = movementData.isBoosting;
      
      socket.broadcast.emit('playerMoved', { 
        id: socket.id, 
        x: movementData.x, 
        y: movementData.y, 
        angle: movementData.angle,
        score: movementData.score,
        isBoosting: movementData.isBoosting
      });
    }
  });

  socket.on('eatCrop', (cropId) => {
    if (crops[cropId] && players[socket.id]) {
      players[socket.id].score += crops[cropId].value;
      delete crops[cropId];
      let newCrop = spawnCrop();
      io.emit('cropEaten', {
        cropId: cropId,
        eaterId: socket.id,
        newScore: players[socket.id].score,
        newCrop: newCrop
      });
    }
  });

  socket.on('tryKill', (preyId) => {
    let predator = players[socket.id];
    let prey = players[preyId];
    
    if (predator && prey) {
      if (predator.score > prey.score * 1.2) {
        let dist = Math.hypot(predator.x - prey.x, predator.y - prey.y);
        let predatorSize = 35 + (predator.score / 5);
        let preySize = 35 + (prey.score / 5);
        
        if (dist < (predatorSize + preySize) / 2.5) {
          let gained = prey.score / 2;
          predator.score += gained;
          delete players[preyId];
          
          io.emit('playerKilled', {
            predatorId: socket.id,
            preyId: preyId,
            predatorNewScore: predator.score
          });
          io.to(preyId).emit('youDied');
        }
      }
    }
  });

  socket.on('disconnect', () => {
    console.log('❌ Déconnexion : ' + socket.id);
    delete players[socket.id];
    io.emit('playerDisconnect', socket.id);
  });
});

http.listen(3000, () => {
  console.log('🌍 Serveur Farm.io allumé sur http://localhost:3000');
});