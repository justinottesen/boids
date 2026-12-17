struct Camera {
    viewProj: mat4x4f,
    invViewProj: mat4x4f,
    position: vec3f,
};
struct Boid {
    pos: vec3f,
    vel: vec3f,
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> boids: array<Boid>;

@vertex fn vs(
    @builtin(vertex_index) vertexIndex: u32,
    @builtin(instance_index) boidIndex: u32,
) -> @builtin(position) vec4f {
    // One small triangle, in the boid's own space.
    let shape = array(
        vec3f( 0.0,   0.3,  0.0),
        vec3f(-0.15, -0.15, 0.0),
        vec3f( 0.15, -0.15, 0.0),
    );
    let boid = boids[boidIndex];
    let corner = shape[vertexIndex];

    let forward = normalize(boid.vel);
    let toCamera = normalize(camera.position - boid.pos);
    let side = normalize(cross(forward, toCamera));

    let world = boid.pos + forward * corner.y + side * corner.x;
    return camera.viewProj * vec4f(world, 1.0);
}

@fragment fn fs() -> @location(0) vec4f {
    return vec4f(0.1, 0.1, 0.15, 1.0);
}