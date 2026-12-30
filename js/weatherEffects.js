export class WeatherEffects {
  constructor(scene) {
    this.time = 0;
    this.turbulence = 0;
    this.crosswind = 0;
    this.stage = scene.postProcessStages.add(new Cesium.PostProcessStage({
      name: "carfs-weather-shader",
      fragmentShader: `
        uniform sampler2D colorTexture;
        in vec2 v_textureCoordinates;
        uniform float u_time;
        uniform float u_turbulence;
        uniform float u_crosswind;

        void main() {
          vec2 uv = v_textureCoordinates;
          float wave = sin(uv.y * 190.0 + u_time * 7.0)
            * sin(uv.x * 75.0 - u_time * 2.3);
          float displacement = wave * u_turbulence * 0.0012
            + sign(u_crosswind) * min(abs(u_crosswind) * 0.00008, 0.001);
          vec4 baseColor = texture(colorTexture, uv);
          vec4 airDistortion = texture(colorTexture, uv + vec2(displacement, 0.0));
          out_FragColor = mix(baseColor, airDistortion, clamp(u_turbulence * 0.55, 0.0, 0.22));
        }
      `,
      uniforms: {
        u_time: () => this.time,
        u_turbulence: () => this.turbulence,
        u_crosswind: () => this.crosswind,
      },
    }));
    this.stage.enabled = false;
  }

  update(dt, turbulence, crosswind) {
    this.time += Math.max(dt, 0);
    this.turbulence = Math.max(0, Math.min(turbulence, 1));
    this.crosswind = Math.max(-100, Math.min(crosswind, 100));
    this.stage.enabled = this.turbulence > 0.01 || Math.abs(this.crosswind) > 1;
  }
}
