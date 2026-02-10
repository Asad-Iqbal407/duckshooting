import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- CONFIGURATION ---
const CONFIG = {
    gravity: 9.8,
    drawSpeed: 2.0, // How fast power builds up
    maxPower: 50,
    minPower: 10,
    stageThreshold: 10, // Ducks to kill to advance
    arrowsPerStage: 25
};

// --- UTILS ---
function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

// --- LEVEL MANAGER ---
class LevelManager {
    constructor(game) {
        this.game = game;
        this.stage = 1;
        this.configs = [
            {
                name: 'Cherry Blossom',
                sky: 0xffd1dc,
                fog: 0xffe6ee,
                ground: 0x98fb98, // Pale Green
                ambient: 0xffe4e1,
                directional: 0xffffff,
                particleColor: 0xff69b4,
                particleType: 'petal',
                duckSpeed: 3,
                spawnInterval: 2.5
            },
            {
                name: 'Golden Autumn',
                sky: 0x87ceeb,
                fog: 0xffd54f,
                ground: 0xffb74d, // Orange
                ambient: 0xffe0b2,
                directional: 0xffecb3,
                particleColor: 0xd35400,
                particleType: 'leaf',
                duckSpeed: 5,
                spawnInterval: 2.0
            },
            {
                name: 'Crystal Glacier',
                sky: 0xe0f7fa,
                fog: 0xb2ebf2,
                ground: 0xffffff, // Snow
                ambient: 0xe1f5fe,
                directional: 0xffffff,
                particleColor: 0xffffff,
                particleType: 'snow',
                duckSpeed: 7,
                spawnInterval: 1.5
            }
        ];
    }

    getCurrentConfig() {
        return this.configs[this.stage - 1] || this.configs[0];
    }

    applyStage(stageIndex) {
        this.stage = stageIndex;
        if (this.stage > this.configs.length) this.stage = 1; // Loop or end? Loop for now.
        
        const cfg = this.getCurrentConfig();
        
        // Update Scene
        this.game.scene.background = new THREE.Color(cfg.sky);
        this.game.scene.fog = new THREE.FogExp2(cfg.fog, 0.02);
        
        // Update Ground
        if (this.game.groundMesh) {
            this.game.groundMesh.material.color.setHex(cfg.ground);
        }

        // Update Lights
        if (this.game.ambientLight) this.game.ambientLight.color.setHex(cfg.ambient);
        if (this.game.dirLight) this.game.dirLight.color.setHex(cfg.directional);

        // Update UI
        document.getElementById('stage-name').innerText = cfg.name;
        const stageLabel = document.querySelector('#stage-info .stat-label');
        if(stageLabel) stageLabel.innerText = `STAGE ${this.stage}`;
        
        // Reset Particles
        this.game.particleSystem.updateConfig(cfg);

        console.log(`Applied Stage ${this.stage}: ${cfg.name}`);
    }
}

// --- PARTICLE SYSTEM ---
class ParticleSystem {
    constructor(scene) {
        this.scene = scene;
        this.particles = [];
        this.count = 200;
        this.geometry = new THREE.BufferGeometry();
        this.material = new THREE.PointsMaterial({
            size: 0.2,
            vertexColors: true,
            transparent: true,
            opacity: 0.8
        });

        const positions = [];
        const colors = [];
        for (let i = 0; i < this.count; i++) {
            positions.push(randomRange(-50, 50), randomRange(0, 30), randomRange(-50, 0));
            colors.push(1, 1, 1);
            this.particles.push({
                velocity: new THREE.Vector3(randomRange(-0.5, 0.5), randomRange(-1, -3), randomRange(-0.5, 0.5))
            });
        }
        
        this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        this.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        
        this.mesh = new THREE.Points(this.geometry, this.material);
        scene.add(this.mesh);
    }

    updateConfig(cfg) {
        const color = new THREE.Color(cfg.particleColor);
        const colors = this.geometry.attributes.color.array;
        for (let i = 0; i < this.count; i++) {
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }
        this.geometry.attributes.color.needsUpdate = true;
    }

    update(dt) {
        const positions = this.geometry.attributes.position.array;
        
        for (let i = 0; i < this.count; i++) {
            const p = this.particles[i];
            
            // Update Y
            positions[i * 3 + 1] += p.velocity.y * dt;
            // Update X/Z (drift)
            positions[i * 3] += p.velocity.x * dt;
            positions[i * 3 + 2] += p.velocity.z * dt;

            // Reset if below ground
            if (positions[i * 3 + 1] < 0) {
                positions[i * 3 + 1] = 30;
                positions[i * 3] = randomRange(-50, 50);
                positions[i * 3 + 2] = randomRange(-50, 0);
            }
        }
        this.geometry.attributes.position.needsUpdate = true;
    }
}

// --- CLASSES ---

class Duck {
    constructor(game) {
        this.game = game;
        this.mesh = new THREE.Group();
        this.isDead = false;
        this.isEscaped = false;
        
        // --- Duck Model (Improved) ---
        // Colors
        const mallardGreen = 0x004400;
        const mallardBrown = 0x5D4037;
        const mallardGrey = 0x9E9E9E;
        const beakYellow = 0xFFC107;
        const white = 0xFFFFFF;

        // Body Group
        const bodyGroup = new THREE.Group();
        this.mesh.add(bodyGroup);

        // Main Body (Oval)
        const bodyGeo = new THREE.SphereGeometry(0.5, 12, 12);
        bodyGeo.scale(1, 0.6, 0.7); // Flattened oval
        const bodyMat = new THREE.MeshStandardMaterial({ color: mallardGrey });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        bodyGroup.add(body);

        // Breast (Brown front)
        const breastGeo = new THREE.SphereGeometry(0.45, 12, 12);
        breastGeo.scale(1, 0.8, 0.6);
        const breastMat = new THREE.MeshStandardMaterial({ color: mallardBrown });
        const breast = new THREE.Mesh(breastGeo, breastMat);
        breast.position.set(0.2, -0.1, 0);
        bodyGroup.add(breast);

        // Neck
        const neckGeo = new THREE.CylinderGeometry(0.15, 0.25, 0.4, 8);
        const neckMat = new THREE.MeshStandardMaterial({ color: mallardBrown });
        const neck = new THREE.Mesh(neckGeo, neckMat);
        neck.position.set(0.4, 0.3, 0);
        neck.rotation.z = -0.3;
        bodyGroup.add(neck);

        // Ring (White neck ring)
        const ringGeo = new THREE.TorusGeometry(0.16, 0.03, 4, 12);
        const ringMat = new THREE.MeshStandardMaterial({ color: white });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(0.4, 0.48, 0);
        ring.rotation.z = -0.3;
        ring.rotation.x = Math.PI/2;
        bodyGroup.add(ring);

        // Head
        const headGeo = new THREE.SphereGeometry(0.22, 12, 12);
        const headMat = new THREE.MeshStandardMaterial({ color: mallardGreen, roughness: 0.3, metalness: 0.2 });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.set(0.5, 0.6, 0);
        bodyGroup.add(head);

        // Beak
        const beakGeo = new THREE.ConeGeometry(0.08, 0.3, 8);
        beakGeo.rotateZ(-Math.PI / 2);
        const beakMat = new THREE.MeshStandardMaterial({ color: beakYellow });
        const beak = new THREE.Mesh(beakGeo, beakMat);
        beak.position.set(0.75, 0.55, 0);
        bodyGroup.add(beak);

        // Tail
        const tailGeo = new THREE.ConeGeometry(0.2, 0.4, 8);
        tailGeo.rotateZ(Math.PI / 2); // Point back
        const tailMat = new THREE.MeshStandardMaterial({ color: white });
        const tail = new THREE.Mesh(tailGeo, tailMat);
        tail.position.set(-0.5, 0.1, 0);
        tail.rotation.z = 0.3;
        bodyGroup.add(tail);

        // Wings (Pivoted)
        const wingGeo = new THREE.BoxGeometry(0.6, 0.05, 0.4);
        wingGeo.translate(0, 0, 0.2); // Pivot at edge
        const wingMat = new THREE.MeshStandardMaterial({ color: mallardGrey });

        this.leftWing = new THREE.Mesh(wingGeo, wingMat);
        this.leftWing.position.set(0, 0.2, 0.3);
        this.leftWing.rotation.x = -0.2; // Angle down slightly
        bodyGroup.add(this.leftWing);

        this.rightWing = new THREE.Mesh(wingGeo, wingMat);
        this.rightWing.position.set(0, 0.2, -0.3);
        this.rightWing.rotation.x = 0.2;
        this.rightWing.rotation.y = Math.PI; // Flip
        bodyGroup.add(this.rightWing);

        // Hitbox
        this.hitbox = new THREE.Box3();
        
        // Spawn Logic
        const cfg = this.game.levelManager.getCurrentConfig();
        const side = Math.random() > 0.5 ? 1 : -1; // Left or Right
        
        this.mesh.position.set(side * 25, randomRange(3, 10), randomRange(-15, -5));
        this.velocity = new THREE.Vector3(-side * cfg.duckSpeed, 0, 0);
        
        // Flight Pattern
        this.flightType = Math.random();
        this.timeAlive = 0;

        game.scene.add(this.mesh);
    }

    update(dt) {
        if (this.isDead) {
            // Fall physics
            this.mesh.position.y -= 5 * dt;
            this.mesh.rotation.z += 10 * dt;
            if (this.mesh.position.y < -1) this.remove();
            return;
        }

        this.timeAlive += dt;
        
        // Movement
        this.mesh.position.addScaledVector(this.velocity, dt);

        // Patterns
        if (this.flightType > 0.3 && this.flightType < 0.7) {
            // Sine Wave
            this.mesh.position.y += Math.sin(this.timeAlive * 3) * dt * 2;
        } else if (this.flightType >= 0.7) {
            // Swoop
            this.mesh.position.z += Math.cos(this.timeAlive * 2) * dt * 2;
        }

        // Face forward
        if (this.velocity.x > 0) this.mesh.rotation.y = 0;
        else this.mesh.rotation.y = Math.PI;

        // Wing Animation (Flap)
        const wingAngle = Math.sin(this.timeAlive * 20) * 0.8;
        this.leftWing.rotation.z = wingAngle; // Flap up/down
        this.rightWing.rotation.z = -wingAngle;
        
        // Body bob
        this.mesh.position.y += Math.sin(this.timeAlive * 10) * 0.02;

        // Check bounds (Escaped)
        if (Math.abs(this.mesh.position.x) > 30) {
            this.isEscaped = true;
            this.remove();
        }

        // Update Hitbox
        this.hitbox.setFromObject(this.mesh);
    }

    hit(isHeadshot) {
        if (this.isDead) return;
        this.isDead = true;
        this.game.onDuckHit(this, isHeadshot);
    }

    remove() {
        this.game.scene.remove(this.mesh);
        this.game.ducks = this.game.ducks.filter(d => d !== this);
    }
}

class Arrow {
    constructor(game, position, quaternion, power) {
        this.game = game;
        this.mesh = new THREE.Group();
        this.isActive = true;

        // --- Arrow Model ---
        // Shaft
        const shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.0);
        shaftGeo.rotateX(-Math.PI / 2); // Point forward Z
        const shaftMat = new THREE.MeshStandardMaterial({ color: 0x8b4513 });
        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        this.mesh.add(shaft);

        // Fletching (Feathers)
        const featherGeo = new THREE.BoxGeometry(0.01, 0.1, 0.2);
        featherGeo.translate(0, 0, 0.4);
        const featherMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        const f1 = new THREE.Mesh(featherGeo, featherMat);
        const f2 = f1.clone(); f2.rotation.z = Math.PI / 2;
        this.mesh.add(f1);
        this.mesh.add(f2);

        // Tip
        const tipGeo = new THREE.ConeGeometry(0.04, 0.1, 8);
        tipGeo.rotateX(Math.PI / 2);
        tipGeo.translate(0, 0, -0.55);
        const tipMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
        const tip = new THREE.Mesh(tipGeo, tipMat);
        this.mesh.add(tip);

        // Physics Init
        this.mesh.position.copy(position);
        this.mesh.quaternion.copy(quaternion);
        
        // Velocity vector: Forward direction * power
        const direction = new THREE.Vector3(0, 0, -1);
        direction.applyQuaternion(quaternion);
        this.velocity = direction.multiplyScalar(power);
        
        // Tip position helper (for collision)
        // Adjusted for scale (original -0.6 * 2 = -1.2)
        this.tipOffset = new THREE.Vector3(0, 0, -1.2);

        // Scale up for better visibility
        this.mesh.scale.set(2, 2, 2);

        game.scene.add(this.mesh);
    }

    update(dt) {
        if (!this.isActive) return;

        // Gravity
        this.velocity.y -= CONFIG.gravity * dt;

        // Move
        const prevPos = this.mesh.position.clone();
        this.mesh.position.addScaledVector(this.velocity, dt);

        // Rotate to follow velocity (arc)
        // Check if velocity is almost zero to avoid NaN errors
        if (this.velocity.lengthSq() > 0.1) {
             const lookAtPos = this.mesh.position.clone().add(this.velocity);
             this.mesh.lookAt(lookAtPos);
        }

        // Collision Check (Raycast segment)
        this.checkCollision(prevPos, this.mesh.position);

        // Ground check
        if (this.mesh.position.y < 0) {
            this.isActive = false;
            // Stick in ground
            this.mesh.position.y = 0; 
            
            this.game.checkProgression();

            // Remove after 3 seconds
            setTimeout(() => {
                this.game.scene.remove(this.mesh);
                this.game.arrows = this.game.arrows.filter(a => a !== this);
            }, 3000);
        }
    }

    checkCollision(p1, p2) {
        // Simple distance check against all ducks
        // For better accuracy, we'd use Raycaster, but AABB/Distance is faster for arcade feel
        
        for (const duck of this.game.ducks) {
            if (duck.isDead) continue;
            
            // Check if arrow line segment intersects duck box
            // Simplified: Check if arrow tip is inside duck hitbox
            // Transform local tip to world
            const tipWorld = this.mesh.position.clone().add(this.tipOffset.clone().applyQuaternion(this.mesh.quaternion));
            
            if (duck.hitbox.containsPoint(tipWorld)) {
                // Hit!
                this.isActive = false;
                this.mesh.parent = duck.mesh; // Stick to duck
                
                // Headshot check (simple height check relative to duck center)
                const isHeadshot = tipWorld.y > duck.mesh.position.y + 0.3;
                
                duck.hit(isHeadshot);
                break;
            }
        }
    }
}

// --- HAND CONTROLLER ---
class HandController {
    constructor(game) {
        this.game = game;
        this.isActive = false;
        this.videoElement = document.getElementById('input_video');
        this.canvasElement = document.getElementById('output_canvas');
        this.canvasCtx = this.canvasElement.getContext('2d');
        
        this.hands = new window.Hands({locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }});

        this.hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        this.hands.onResults(this.onResults.bind(this));
        
        this.camera = null;
        this.isPinching = false;
        this.pinchThreshold = 0.05; // Distance between thumb and index
        
        // Smoothing
        this.targetRotation = { x: 0, y: 0 };
    }

    start() {
        this.isActive = true;
        document.getElementById('webcam-container').style.display = 'block';
        
        this.camera = new window.Camera(this.videoElement, {
            onFrame: async () => {
                await this.hands.send({image: this.videoElement});
            },
            width: 320,
            height: 240
        });
        
        this.camera.start();
    }

    stop() {
        this.isActive = false;
        if (this.camera) this.camera.stop(); // Note: CameraUtils stop might not be fully supported in all versions, but we try.
        document.getElementById('webcam-container').style.display = 'none';
    }

    onResults(results) {
        if (!this.isActive) return;

        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
        this.canvasCtx.drawImage(results.image, 0, 0, this.canvasElement.width, this.canvasElement.height);

        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            
            // Draw landmarks
            window.drawConnectors(this.canvasCtx, landmarks, window.HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 2});
            window.drawLandmarks(this.canvasCtx, landmarks, {color: '#FF0000', lineWidth: 1});

            // Control Logic
            // Index Finger Tip (8) for Aiming
            const indexTip = landmarks[8];
            const thumbTip = landmarks[4];
            
            // Map 0..1 to Screen Space Rotation
            // Reduced sensitivity for better control (approx half of previous)
            const targetY = (0.5 - indexTip.x) * 1.5; // Was 3.0
            const targetX = (0.5 - indexTip.y) * 1.0; // Was 2.0
            
            // Smoothly update game camera target
            // We'll update the game's camera directly or set a target for it
            this.game.targetRotation = { x: targetX, y: targetY };

            // Pinch Detection (Fire)
            // Distance between 4 and 8
            const distance = Math.sqrt(
                Math.pow(indexTip.x - thumbTip.x, 2) + 
                Math.pow(indexTip.y - thumbTip.y, 2)
            );

            if (distance < this.pinchThreshold) {
                if (!this.isPinching) {
                    this.isPinching = true;
                    this.game.triggerFire(); // Fire on pinch start
                }
            } else {
                this.isPinching = false;
            }
        }
        this.canvasCtx.restore();
    }
}

class Game {
    constructor() {
        this.initThree();
        this.initGame();
        this.initInputs();
        this.animate();
    }

    initThree() {
        this.container = document.getElementById('game-container');
        
        // Scene
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0xffe6ee, 0.02); // Cherry Blossom Fog

        // Camera
        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 1.6, 5); // Eye level

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.container.appendChild(this.renderer.domElement);

        // Lighting
        this.ambientLight = new THREE.AmbientLight(0xffe4e1, 0.6);
        this.scene.add(this.ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xffffff, 1);
        this.dirLight.position.set(10, 20, 10);
        this.dirLight.castShadow = true;
        this.scene.add(this.dirLight);

        // Ground
        const groundGeo = new THREE.PlaneGeometry(100, 100);
        groundGeo.rotateX(-Math.PI / 2);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0x98fb98 });
        this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
        this.groundMesh.receiveShadow = true;
        this.scene.add(this.groundMesh);

        // Bow Model (Attached to Camera)
        this.bowGroup = new THREE.Group();
        this.camera.add(this.bowGroup);
        this.scene.add(this.camera); // Add camera to scene so bow is visible
        this.createBow();

        // Helpers
        window.addEventListener('resize', () => this.onWindowResize(), false);
        this.clock = new THREE.Clock();
    }

    createBow() {
        // Simple composite bow
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d4037 });
        
        // Handle
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4), woodMat);
        handle.rotation.z = Math.PI / 2;
        this.bowGroup.add(handle);

        // Limbs (Upper)
        const upperLimb = new THREE.Mesh(new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.2, 0, 0),
                new THREE.Vector3(0.6, 0.2, 0),
                new THREE.Vector3(0.7, 0.4, 0.1)
            ]), 8, 0.02, 4, false
        ), woodMat);
        this.bowGroup.add(upperLimb);

        // Limbs (Lower)
        const lowerLimb = upperLimb.clone();
        lowerLimb.rotation.z = Math.PI;
        this.bowGroup.add(lowerLimb);

        // String (Visual only)
        const stringGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0.7, 0.4, 0.1),
            new THREE.Vector3(-0.7, 0.4, 0.1) // Rotated by PI, so coords flip
        ]);
        this.stringLine = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
        this.bowGroup.add(this.stringLine);

        // Positioning: Down and right relative to camera
        this.bowGroup.position.set(0.3, -0.2, -0.5);
        this.bowGroup.rotation.y = -0.1;
    }

    initGame() {
        this.levelManager = new LevelManager(this);
        this.particleSystem = new ParticleSystem(this.scene);
        
        this.ducks = [];
        this.arrows = [];
        this.score = 0;
        this.arrowsLeft = CONFIG.arrowsPerStage;
        this.ducksKilledInStage = 0;
        
        this.isDrawing = false;
        this.drawPower = 0;
        this.isPlaying = false;
        
        this.spawnTimer = 0;
        this.inputType = 'mouse'; // 'mouse' or 'webcam'
        this.targetRotation = { x: 0, y: 0 }; // For webcam smoothing
        
        // Initial Stage Setup
        this.nextStageIndex = 1;
        // Don't start game loop yet, wait for button click
        
        this.handController = new HandController(this);
    }

    initInputs() {
        // Click to Fire logic (Auto-draw)
        document.addEventListener('mousedown', (e) => {
            if (this.inputType === 'mobile') {
                this.handleTouch(e.clientX, e.clientY);
                return;
            }
            if (this.inputType !== 'mouse') return;
            if (!this.isPlaying || this.arrowsLeft <= 0 || !this.isReadyToFire) return;
            this.triggerFire();
        });
        
        // Touch Support for Mobile
        document.addEventListener('touchstart', (e) => {
            if (this.inputType !== 'mobile') return;
            // Prevent default zooming/scrolling
            // e.preventDefault(); // Might block button clicks if global
            
            if (!this.isPlaying) return;
            
            const touch = e.touches[0];
            this.handleTouch(touch.clientX, touch.clientY);
        }, { passive: false });

        // Pointer Lock Movement
        document.addEventListener('mousemove', (e) => {
            if (this.inputType !== 'mouse') return;
            if (!this.isPlaying) return;
            
            // Use movementX/Y for infinite scrolling (Pointer Lock)
            const sensitivity = 0.002;
            
            this.camera.rotation.y -= e.movementX * sensitivity;
            this.camera.rotation.x -= e.movementY * sensitivity;
            
            this.camera.rotation.x = Math.max(-1.0, Math.min(1.0, this.camera.rotation.x));
            this.camera.rotation.y = Math.max(-1.5, Math.min(1.5, this.camera.rotation.y));
        });
        
        // Start Buttons
        document.getElementById('start-btn').addEventListener('click', () => {
            this.setInputMode(this.inputType || 'mouse');
            this.startRound();
        });

        document.getElementById('webcam-btn').addEventListener('click', () => {
            this.setInputMode('webcam');
            this.startRound();
        });
        
        document.getElementById('mobile-btn').addEventListener('click', () => {
            this.setInputMode('mobile');
            this.startRound();
        });
        
        // Re-lock on click if lost (Mouse only)
        this.container.addEventListener('click', () => {
            if (this.isPlaying && this.inputType === 'mouse') this.container.requestPointerLock();
        });
    }

    handleTouch(clientX, clientY) {
        if (!this.isPlaying) return;
        
        // Raycast from camera
        const mouse = new THREE.Vector2();
        const rect = this.renderer.domElement.getBoundingClientRect();
        mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
        
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.camera);
        
        // Check intersections with all ducks
        // We need to check against duck meshes (groups or children)
        // Since ducks are Groups with children, we check recursively
        
        const hitDucks = [];
        this.ducks.forEach(duck => {
            if (duck.isDead) return;
            
            // Intersect with the duck's mesh group
            const intersects = raycaster.intersectObject(duck.mesh, true);
            if (intersects.length > 0) {
                hitDucks.push({ duck: duck, distance: intersects[0].distance, point: intersects[0].point });
            }
        });
        
        if (hitDucks.length > 0) {
            // Find closest
            hitDucks.sort((a, b) => a.distance - b.distance);
            const hit = hitDucks[0];
            
            // Headshot check (simple height check)
            const isHeadshot = hit.point.y > hit.duck.mesh.position.y + 0.3;
            
            hit.duck.hit(isHeadshot);
        }
    }

    setInputMode(mode) {
        this.inputType = mode;
        document.getElementById('start-screen').style.display = 'none';
        
        // Toggle Hand Controller
        if (mode === 'webcam') {
            this.handController.start();
        } else {
            this.handController.stop();
        }
        
        const crosshairEl = document.getElementById('crosshair');
        const powerEl = document.getElementById('power-meter-container');
        const arrowsBox = document.getElementById('arrows-box');

        if (mode === 'mobile') {
            this.bowGroup.visible = false;
            if (crosshairEl) crosshairEl.style.display = 'none';
            if (powerEl) powerEl.style.display = 'none';
            if (arrowsBox) arrowsBox.style.display = 'none';
        } else {
            this.bowGroup.visible = true;
            if (crosshairEl) crosshairEl.style.display = 'block';
            if (powerEl) powerEl.style.display = 'block';
            if (arrowsBox) arrowsBox.style.display = 'block';
        }
    }
    
    triggerFire() {
        if (!this.isPlaying || this.arrowsLeft <= 0 || !this.isReadyToFire) return;

        // Fire immediately with full power
        this.drawPower = CONFIG.maxPower;
        this.fireArrow();
        
        // Cooldown / Reload time
        this.isReadyToFire = false;
        this.drawPower = 0;
        this.updateUI();
        
        setTimeout(() => {
            this.isReadyToFire = true;
        }, 500);
    }

    fireArrow() {
        if (this.arrowsLeft <= 0) return;
        
        this.arrowsLeft--;
        
        // Create Arrow at camera position + offset
        // We want it to fire "through" the crosshair (center screen)
        // Which corresponds to the camera's forward vector
        
        const arrow = new Arrow(
            this,
            this.camera.position.clone(), // Start at eye
            this.camera.quaternion.clone(), // Face same way as camera
            this.drawPower
        );
        this.arrows.push(arrow);
        
        // Recoil
        this.camera.rotation.x += 0.02;
    }

    spawnDuck() {
        const duck = new Duck(this);
        this.ducks.push(duck);
    }

    onDuckHit(duck, isHeadshot) {
        let points = isHeadshot ? 500 : 100;
        this.score += points;
        this.ducksKilledInStage++;
        
        this.showMessage(isHeadshot ? "HEADSHOT! +500" : "+100");
        this.updateUI();
        
        this.checkProgression();
    }
    
    checkProgression() {
        if (this.ducksKilledInStage >= CONFIG.stageThreshold) {
            this.endRound(true); // Win
        } else if (this.arrowsLeft === 0) {
            // Check if any arrows are still flying
            if (this.arrows.some(a => a.isActive)) return; // Wait for them to land
            
            // If no arrows left flying and threshold not met
            if (this.ducksKilledInStage < CONFIG.stageThreshold) {
                this.endRound(false); // Loss
            }
        }
    }

    endRound(isWin) {
        if (!this.isPlaying) return; // Prevent double trigger
        this.isPlaying = false;
        document.exitPointerLock();
        
        // Stop hand controller if it was active
        if (this.inputType === 'webcam') {
            this.handController.stop();
        }
        
        const title = document.getElementById('screen-title');
        const desc = document.getElementById('screen-desc');
        const btn = document.getElementById('start-btn');
        const webcamBtn = document.getElementById('webcam-btn');
        const mobileBtn = document.getElementById('mobile-btn');
        const screen = document.getElementById('start-screen');
        const tutorial = document.getElementById('tutorial-text');
        
        tutorial.style.display = 'none';
        screen.style.display = 'flex';
        
        // Show all mode buttons again so user can switch
        if (webcamBtn) webcamBtn.style.display = 'block';
        if (mobileBtn) mobileBtn.style.display = 'block';

        if (isWin) {
            // Check if it was the final stage
            if (this.levelManager.stage >= this.levelManager.configs.length) {
                // Game Victory
                title.innerText = "GRAND VICTORY!";
                title.style.color = "#FFD700"; // Gold
                desc.innerText = "You have conquered all seasons! A true master archer.";
                btn.innerText = "PLAY AGAIN";
                
                // Reset to Stage 1 for next play
                this.nextStageIndex = 1; 
            } else {
                // Stage Cleared
                title.innerText = "STAGE CLEARED!";
                title.style.color = "#4caf50"; // Green
                desc.innerText = `Excellent! ${this.ducksKilledInStage} ducks hunted.`;
                btn.innerText = "ENTER NEXT STAGE";
                
                this.nextStageIndex = this.levelManager.stage + 1;
            }
        } else {
            // Game Over
            title.innerText = "GAME OVER";
            title.style.color = "#f44336"; // Red
            desc.innerText = "You ran out of arrows!";
            btn.innerText = "TRY AGAIN";
            
            this.nextStageIndex = this.levelManager.stage; // Retry same stage
        }

        // Clean up scene (remove arrows/ducks)
        this.cleanupScene();
    }
    
    cleanupScene() {
        // Remove all ducks
        this.ducks.forEach(d => {
            this.scene.remove(d.mesh);
            d.mesh.traverse(obj => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) {
                    if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                    else obj.material.dispose();
                }
            });
        });
        this.ducks = [];
        
        // Remove all arrows
        this.arrows.forEach(a => {
            this.scene.remove(a.mesh);
            a.mesh.traverse(obj => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) {
                    if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                    else obj.material.dispose();
                }
            });
        });
        this.arrows = [];
    }

    startRound() {
        this.isPlaying = true;
        this.isReadyToFire = true;
        
        this.arrowsLeft = CONFIG.arrowsPerStage;
        this.ducksKilledInStage = 0;
        
        // Reset score only if it's a new game or a retry of the first stage
        // If advancing to next stage, we keep the score.
        // If retrying current stage, we reset the score to what it was at start of stage.
        // For simplicity: Reset score if retrying or if starting from Stage 1.
        if (this.nextStageIndex === 1) {
            this.score = 0;
        } else if (this.nextStageIndex === this.levelManager.stage) {
            // This is a retry of the current stage
            // We could track scoreAtStartOfStage, but let's just reset for now 
            // as per common arcade logic for "Game Over -> Retry".
            this.score = 0; 
        }
        
        this.levelManager.applyStage(this.nextStageIndex);
        this.updateUI();
        if (this.inputType === 'mouse') this.container.requestPointerLock();
    }

    showMessage(text) {
        const el = document.getElementById('message-area');
        el.innerText = text;
        el.style.opacity = 1;
        setTimeout(() => { el.style.opacity = 0; }, 2000);
    }

    updateUI() {
        document.getElementById('score').innerText = this.score;
        document.getElementById('arrows').innerText = this.arrowsLeft;
        
        const powerPct = ((this.drawPower - CONFIG.minPower) / (CONFIG.maxPower - CONFIG.minPower)) * 100;
        document.getElementById('power-fill').style.width = this.isDrawing ? `${powerPct}%` : '0%';
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        requestAnimationFrame(this.animate.bind(this));
        
        const dt = this.clock.getDelta();

        if (this.isPlaying) {
            // Webcam Smoothing
            if (this.inputType === 'webcam') {
                // Lerp towards target rotation
                this.camera.rotation.x += (this.targetRotation.x - this.camera.rotation.x) * 5 * dt;
                this.camera.rotation.y += (this.targetRotation.y - this.camera.rotation.y) * 5 * dt;
                
                // Clamp
                this.camera.rotation.x = Math.max(-1.0, Math.min(1.0, this.camera.rotation.x));
                this.camera.rotation.y = Math.max(-1.5, Math.min(1.5, this.camera.rotation.y));
            }

            // Sway
            const targetX = (this.camera.rotation.x) * 0.1;
            const targetY = (this.camera.rotation.y) * -0.1; 
            this.bowGroup.position.x += (0.3 + targetY - this.bowGroup.position.x) * 5 * dt;
            this.bowGroup.position.y += (-0.2 + targetX - this.bowGroup.position.y) * 5 * dt;

            // Drawing Bow (Visual only now, since auto-fire)
            if (!this.isReadyToFire) {
                 this.stringLine.scale.set(1, 1, 0.1);
            } else {
                 this.stringLine.scale.set(1, 1, 1);
            }

            // Spawning
            this.spawnTimer += dt;
            if (this.spawnTimer > this.levelManager.getCurrentConfig().spawnInterval) {
                this.spawnDuck();
                this.spawnTimer = 0;
            }
        }

        // Updates
        this.ducks.forEach(d => d.update(dt));
        this.arrows.forEach(a => a.update(dt));
        this.particleSystem.update(dt);
        
        this.renderer.render(this.scene, this.camera);
    }
}

// Start
window.onload = () => {
    new Game();
};
