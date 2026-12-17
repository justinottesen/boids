struct Boid {
    pos: vec3f,
    vel: vec3f,
};
struct Sim {
    cameraPos: vec3f,
    dt: f32,
};

@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read> boidsIn: array<Boid>;
@group(0) @binding(2) var<storage, read_write> boidsOut: array<Boid>;

const VIEW_RADIUS = 6.0;     // how far a boid can see other boids
const AVOID_RADIUS = 2.0;    // closer than this is too close

const SEPARATION = 8.0;      // how hard to steer away from boids that are too close
const ALIGNMENT = 1.5;       // how hard to match the neighbours' direction
const COHESION = 0.4;        // how hard to steer towards the neighbours' centre

const MIN_SPEED = 3.0;
const MAX_SPEED = 7.0;

const CAMERA_AVOID_RADIUS = 4.0;    // personal space around the camera
const CAMERA_AVOID = 10.0;
const CAMERA_FOLLOW_RADIUS = 15.0;  // further than this, get pulled back
const CAMERA_FOLLOW = 1.0;

const FLOOR_MARGIN = 2.0;    // stay at least this far above the floor
const FLOOR_AVOID = 10.0;

@compute @workgroup_size(64)
fn step(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= arrayLength(&boidsIn)) {
        return;
    }

    let count = arrayLength(&boidsIn);
    if (i >= count) {
        return;
    }

    var boid = boidsIn[i];

    // Look at every other boid and gather what the three rules need.
    var centre = vec3f(0.0);     // sum of neighbours' positions
    var heading = vec3f(0.0);    // sum of neighbours' velocities
    var away = vec3f(0.0);       // push away from the ones that are too close
    var neighbours = 0.0;
    for (var j = 0u; j < count; j++) {
        if (j == i) {
            continue;
        }
        let other = boidsIn[j];
        let offset = other.pos - boid.pos;
        let dist = length(offset);
        if (dist > VIEW_RADIUS) {
            continue;
        }
        centre += other.pos;
        heading += other.vel;
        neighbours += 1.0;
        if (dist < AVOID_RADIUS) {
            // Stronger the closer they are.
            away -= offset / max(dist, 0.001) * (AVOID_RADIUS - dist);
        }
    }

    var accel = away * SEPARATION;
    if (neighbours > 0.0) {
        accel += (heading / neighbours - boid.vel) * ALIGNMENT;
        accel += (centre / neighbours - boid.pos) * COHESION;
    }

    // The camera: keep out of its personal space, but don't stray too far.
    let toCamera = sim.cameraPos - boid.pos;
    let cameraDist = length(toCamera);
    let cameraDir = toCamera / max(cameraDist, 0.001);
    accel -= cameraDir * max(CAMERA_AVOID_RADIUS - cameraDist, 0.0) * CAMERA_AVOID;
    accel += cameraDir * max(cameraDist - CAMERA_FOLLOW_RADIUS, 0.0) * CAMERA_FOLLOW;

    // The floor.
    accel.y += max(FLOOR_MARGIN - boid.pos.y, 0.0) * FLOOR_AVOID;

    boid.vel += accel * sim.dt;

    // Keep the speed within limits without changing the direction.
    let speed = length(boid.vel);
    boid.vel = boid.vel / max(speed, 0.001) * clamp(speed, MIN_SPEED, MAX_SPEED);

    boid.pos += boid.vel * sim.dt;

    boidsOut[i] = boid;
}