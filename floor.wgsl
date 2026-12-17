struct Camera {
    viewProj: mat4x4f,
    invViewProj: mat4x4f,
    position: vec3f,
};
@group(0) @binding(0) var<uniform> camera: Camera;

const SKY = vec3f(0.5, 0.8, 0.9);
const FOG_DENSITY = 0.004;

struct VSOutput {
    @builtin(position) position: vec4f,
    @location(0) clip: vec2f,
}

@vertex fn vs(@builtin(vertex_index) vertexIndex: u32) -> VSOutput {
    let corners = array(
        vec2f(-1, -1), vec2f( 1, -1), vec2f( 1, 1),
        vec2f(-1, -1), vec2f( 1,  1), vec2f(-1, 1),
    );
    let c = corners[vertexIndex];

    var out: VSOutput;
    out.position = vec4f(c, 0.0, 1.0);
    out.clip = c;
    return out;
}

@fragment fn fs(in: VSOutput) -> @location(0) vec4f {
    // The line of sight through this pixel.
    let farPoint = camera.invViewProj * vec4f(in.clip, 1.0, 1.0);
    let dir = normalize(farPoint.xyz / farPoint.w - camera.position);

    // Where that line meets the floor (y = 0).
    let t = -camera.position.y / dir.y;
    let hit = camera.position.xz + dir.xz * t;

    // How much floor a single pixel covers at that spot.
    let footprint = max(length(dpdx(hit)), length(dpdy(hit)));

    if (t <= 0.0) {
        return vec4f(SKY, 1.0);   // the floor is behind us: this pixel is sky
    }

    let cell = floor(hit);
    let checker = vec3f(mix(vec3f(0.0039, 0.3922, 0.0118), vec3f(0.2196, 0.5020, 0.0157), abs(cell.x + cell.y) % 2.0));

    // Tiles smaller than a pixel fade to mid-grey, the average of black and white.
    let detail = 1.0 - smoothstep(0.25, 1.0, footprint);
    let ground = vec3f(mix(SKY, checker, detail));

    // Haze: blend into the sky close to the horizon.
    let fog = 1.0 - exp(-t * FOG_DENSITY);
    return vec4f(mix(ground, SKY, fog), 1.0);
}