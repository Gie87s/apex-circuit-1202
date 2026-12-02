import { VIEW_W, VIEW_H, PALETTE, LAPS } from './config.js';

let camX = null;
let camY = null;

/**
 * Resets camera tracking to snap to the player's position.
 */
export function resetCamera() {
    camX = null;
    camY = null;
}

/**
 * Helper: Draws a polygon to avoid using ctx.arc.
 */
function drawPolygon(ctx, pts, fillStyle, strokeStyle, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
    }
    if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth || 1;
        ctx.stroke();
    }
}

/**
 * Helper: Draws a circle-like shape using a polygon.
 */
function drawCircle(ctx, x, y, r, fillStyle) {
    const pts = [];
    for (let i = 0; i < 32; i++) {
        const angle = (i / 32) * Math.PI * 2;
        pts.push([x + Math.cos(angle) * r, y + Math.sin(angle) * r]);
    }
    drawPolygon(ctx, pts, fillStyle);
}

/**
 * Helper: Draws a rounded rectangle approximation using lines.
 */
function drawRoundedRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.lineTo(x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.lineTo(x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.lineTo(x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.closePath();
    if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
    if (strokeStyle) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth; ctx.stroke(); }
}

/**
 * Draws a car as an octagonal capsule.
 */
function drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    ctx.scale(2.2, 2.2);

    const w = 39, h = 18;
    const pts = [
        [w/2, h/4], [w/2-5, h/2], [-w/2+5, h/2], [-w/2, h/4],
        [-w/2, -h/4], [-w/2+5, -h/2], [w/2-5, -h/2], [w/2, -h/4]
    ];
    drawPolygon(ctx, pts, car.color);

    ctx.beginPath();
    ctx.moveTo(-w/2, 0);
    ctx.lineTo(w/2, 0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#333';
    ctx.fillRect(-5, -h/4, 10, h/2);

    ctx.restore();
}

export function render(context, world, currentTime) {
    const ctx = context;

    // 1. Fill background
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // 2. Camera setup
    const player = world.cars[0];
    const targetX = player.x + player.vx * 0.5;
    const targetY = player.y + player.vy * 0.5;
    if (camX === null) {
        camX = targetX;
        camY = targetY;
    } else {
        camX += (targetX - camX) * 0.1;
        camY += (targetY - camY) * 0.1;
    }

    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(0.85, 0.85);
    ctx.translate(-camX, -camY);

    // 3. Track
    const minX = Math.min(...world.track.points.map(p => p.x)) - 100;
    const maxX = Math.max(...world.track.points.map(p => p.x)) + 100;
    const minY = Math.min(...world.track.points.map(p => p.y)) - 100;
    const maxY = Math.max(...world.track.points.map(p => p.y)) + 100;
    drawRoundedRect(ctx, minX, minY, maxX - minX, maxY - minY, 50, PALETTE.grass);

    ctx.beginPath();
    ctx.moveTo(world.track.points[0].x, world.track.points[0].y);
    for (let i = 1; i < world.track.points.length; i++) {
        ctx.lineTo(world.track.points[i].x, world.track.points[i].y);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';

    ctx.strokeStyle = PALETTE.edge;
    ctx.lineWidth = world.track.width;
    ctx.stroke();

    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = world.track.width - 10;
    ctx.stroke();

    ctx.strokeStyle = PALETTE.edgeInner;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.5;
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Start/Finish Line
    const p0 = world.track.points[0];
    const perp = { x: -p0.diry, y: p0.dirx };
    const startLineW = world.track.width;
    const sX = p0.x - perp.x * startLineW / 2;
    const sY = p0.y - perp.y * startLineW / 2;
    const eX = p0.x + perp.x * startLineW / 2;
    const eY = p0.y + perp.y * startLineW / 2;
    ctx.strokeStyle = PALETTE.startLine;
    ctx.lineWidth = 10;
    for (let i = 0; i < 5; i++) {
        const segStart = i / 5;
        const segEnd = (i + 0.5) / 5;
        ctx.beginPath();
        ctx.moveTo(sX + (eX - sX) * segStart, sY + (eY - sY) * segStart);
        ctx.lineTo(sX + (eX - sX) * segEnd, sY + (eY - sY) * segEnd);
        ctx.stroke();
    }

    // Chevrons
    ctx.strokeStyle = 'rgba(128, 0, 128, 0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < world.track.points.length; i += 40) {
        const p = world.track.points[i];
        const dir = { x: p.dirx, y: p.diry };
        const pPerp = { x: -p.diry, y: p.dirx };
        ctx.beginPath();
        ctx.moveTo(p.x - pPerp.x * 5 + dir.x * 10, p.y - pPerp.y * 5 + dir.y * 10);
        ctx.lineTo(p.x + dir.x * 20, p.y + dir.y * 20);
        ctx.lineTo(p.x + pPerp.x * 5 + dir.x * 10, p.y + pPerp.y * 5 + dir.y * 10);
        ctx.stroke();
    }

    // 4. Skid marks
    for (const mark of world.skidMarks) {
        ctx.save();
        ctx.translate(mark.x, mark.y);
        ctx.rotate(mark.a);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(-8, -6, 16, 12);
        ctx.restore();
    }

    // 5. Cars
    for (let i = world.order.length - 1; i >= 0; i--) {
        drawCar(ctx, world.cars[world.order[i]]);
    }
    ctx.restore();

    // 6. HUD (Screen Space)
    ctx.fillStyle = PALETTE.hud;
    drawRoundedRect(ctx, 20, 20, 250, 150, 10, PALETTE.hud, PALETTE.edge, 2);
    ctx.fillStyle = 'white';
    ctx.font = '20px sans-serif';
    ctx.fillText(`LAP ${player.lap + 1}/${LAPS}`, 40, 50);
    ctx.fillText(`POS ${world.order.indexOf(0) + 1}/${world.cars.length}`, 40, 75);
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`${Math.round(Math.hypot(player.vx, player.vy) * 0.35)} km/h`, 40, 120);
    ctx.font = '16px sans-serif';
    ctx.fillText(`TIME: ${world.raceTime.toFixed(1)}`, 40, 150);

    // Minimap
    drawRoundedRect(ctx, VIEW_W - 240, 20, 220, 170, 10, PALETTE.hud, PALETTE.edge, 2);
    const mScaleX = 200 / (maxX - minX);
    const mScaleY = 150 / (maxY - minY);
    const mScale = Math.min(mScaleX, mScaleY);
    ctx.strokeStyle = PALETTE.edge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < world.track.points.length; i++) {
        const p = world.track.points[i];
        const mx = VIEW_W - 230 + (p.x - minX) * mScale;
        const my = 30 + (p.y - minY) * mScale;
        if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    }
    ctx.stroke();
    for (const car of world.cars) {
        const mx = VIEW_W - 230 + (car.x - minX) * mScale;
        const my = 30 + (car.y - minY) * mScale;
        drawCircle(ctx, mx, my, car.isPlayer ? 6 : 4, car.color);
    }

    // 7. Grid/Finished
    if (world.state === 'grid') {
        const activeLights = Math.ceil(world.countdown);
        ctx.fillStyle = 'black';
        drawRoundedRect(ctx, VIEW_W / 2 - 100, 50, 200, 100, 10, '#333');
        for (let i = 0; i < 3; i++) {
            drawCircle(ctx, VIEW_W / 2 - 60 + i * 60, 100, 20, (i < activeLights) ? 'red' : '#555');
        }
        if (activeLights <= 0) {
            ctx.fillStyle = 'green';
            ctx.font = 'bold 50px sans-serif';
            ctx.fillText('GO!', VIEW_W / 2 - 40, 200);
        }
    } else if (world.state === 'finished') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.fillStyle = 'white';
        ctx.font = 'bold 80px sans-serif';
        const isWin = world.order[0] === 0;
        ctx.fillStyle = isWin ? 'green' : 'white';
        ctx.fillText(isWin ? 'VICTORY' : `FINISHED P${world.order.indexOf(0) + 1}`, VIEW_W / 2 - 200, VIEW_H / 2);
        ctx.font = '30px sans-serif';
        ctx.fillText(`Total Time: ${world.raceTime.toFixed(2)}`, VIEW_W / 2 - 150, VIEW_H / 2 + 60);
        ctx.fillText('Press R to race again', VIEW_W / 2 - 150, VIEW_H / 2 + 150);
    }
}
