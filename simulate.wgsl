struct Boid {
    pos: vec3f,
    vel: vec3f,
};
struct Sim {
    dt: f32,
};

@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read> boidsIn: array<Boid>;
@group(0) @binding(2) var<storage, read_write> boidsOut: array<Boid>;

// The box the boids are kept inside.
const BOUNDS_MIN = vec3f(-20.0,  1.0, -30.0);
const BOUNDS_MAX = vec3f( 20.0, 15.0,  10.0);

@compute @workgroup_size(64)
fn step(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= arrayLength(&boidsIn)) {
        return;
    }

    var boid = boidsIn[i];

    // (the flocking rules will adjust boid.vel here)

    // Turn around at the walls of the box.
    boid.vel = select(boid.vel,  abs(boid.vel), boid.pos < BOUNDS_MIN);
    boid.vel = select(boid.vel, -abs(boid.vel), boid.pos > BOUNDS_MAX);

    boid.pos += boid.vel * sim.dt;
    boidsOut[i] = boid;
}