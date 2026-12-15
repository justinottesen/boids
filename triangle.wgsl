@group(0) @binding(0) var<uniform> time: f32;

struct VSOutput {
    @builtin(position) position: vec4f,
    @location(0) color: vec4f,
};

@vertex fn vs(
    @builtin(vertex_index) vertexIndex : u32
) -> VSOutput {
    let pos = array(
        vec2f( 0.0,  0.5),  // top center
        vec2f(-0.5, -0.5),  // bottom left
        vec2f( 0.5, -0.5)   // bottom right
    );

    let t = time + f32(vertexIndex) * radians(120);

    var out: VSOutput;
    out.position = vec4f(pos[vertexIndex], 0.0, 1.0);
    out.color = vec4f(remap(sin(t),  -1, 1),
                      remap(cos(t),  -1, 1), 
                      remap(-sin(t), -1, 1), 
                      remap(-cos(t), -1, 1));
    return out;
}

@fragment fn fs(in: VSOutput) -> @location(0) vec4f {
    return in.color;
}

fn remap(value: f32, low: f32, high: f32) -> f32 {
    return (value - low) / (high - low);
}