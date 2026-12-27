using UnityEngine;
using UnityEngine.Rendering;

// The camera moves faster than a raindrop. A wrapped, world-space field keeps
// the view populated through hairpins, while tyre spray stays on the road.
[DisallowMultipleComponent, RequireComponent(typeof(Camera))]
public sealed class Precipitation : MonoBehaviour
{
    const int WeatherLayer = 10;
    const int Seeds = 8192;
    static readonly int Amount = Shader.PropertyToID("_Density");
    static readonly int Travel = Shader.PropertyToID("_CameraVelocity");
    readonly System.Random rng = new System.Random(85733);
    Mesh field;
    MeshRenderer drops, flakes;
    ParticleSystem plume;
    Material rainMat, snowMat, mistMat;
    Vector3 lastCamera, lastCar, cameraVelocity;
    bool started;
    float accumulated;

    float Unit() => (float)rng.NextDouble();

    Mesh MakeSeeds()
    {
        var vertices = new Vector3[Seeds * 4];
        var uv = new Vector2[vertices.Length];
        var indices = new int[Seeds * 6];
        for (int i = 0; i < Seeds; i++) {
            int k = i * 4, j = i * 6;
            Vector3 seed = new Vector3(Unit(), Unit(), Unit());
            for (int n = 0; n < 4; n++) vertices[k+n] = seed;
            uv[k] = Vector2.zero;
            uv[k+1] = Vector2.right;
            uv[k+2] = Vector2.one;
            uv[k+3] = Vector2.up;
            indices[j] = indices[j+3] = k;
            indices[j+1] = k + 1;
            indices[j+2] = indices[j+4] = k + 2;
            indices[j+5] = k + 3;
        }
        var mesh = new Mesh { name = "Precipitation seeds", vertices = vertices, uv = uv, triangles = indices };
        mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 62f);
        mesh.UploadMeshData(true);
        return mesh;
    }

    GameObject Child(string title)
    {
        var child = new GameObject(title) { layer = WeatherLayer };
        child.transform.SetParent(transform, false);
        return child;
    }

    static void SetupRenderer(Renderer view, Material material)
    {
        view.sharedMaterial = material;
        view.shadowCastingMode = ShadowCastingMode.Off;
        view.receiveShadows = false;
        view.lightProbeUsage = LightProbeUsage.Off;
        view.reflectionProbeUsage = ReflectionProbeUsage.Off;
    }

    MeshRenderer Weather(string title, Material mat)
    {
        var child = Child(title);
        child.AddComponent<MeshFilter>().sharedMesh = field;
        var view = child.AddComponent<MeshRenderer>();
        SetupRenderer(view, mat);
        view.enabled = false;
        return view;
    }

    void Awake()
    {
        var shader = Resources.Load<Shader>("Shaders/Precipitation");
        field = MakeSeeds();
        rainMat = new Material(shader) { name = "Raindrops" };
        snowMat = new Material(shader) { name = "Snowfall" };
        mistMat = new Material(shader) { name = "Wheel spray" };
        rainMat.SetFloat("_Mode", 0f);
        snowMat.SetFloat("_Mode", 1f);
        mistMat.SetFloat("_Mode", 2f);
        drops = Weather("Rain", rainMat);
        flakes = Weather("Snow", snowMat);

        plume = Child("Tyre spray").AddComponent<ParticleSystem>();
        plume.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
        var main = plume.main;
        main.maxParticles = 420;
        main.playOnAwake = false;
        main.simulationSpace = ParticleSystemSimulationSpace.World;
        main.cullingMode = ParticleSystemCullingMode.AlwaysSimulate;
        main.gravityModifier = .16f;
        var shape = plume.shape;
        shape.enabled = false;
        var emitter = plume.emission;
        emitter.enabled = false;
        var size = plume.sizeOverLifetime;
        size.enabled = true;
        size.size = new ParticleSystem.MinMaxCurve(1f, AnimationCurve.EaseInOut(0f, .34f, 1f, 1.35f));
        var gradient = new Gradient();
        gradient.SetKeys(new[] {
            new GradientColorKey(Color.white, 0f), new GradientColorKey(Color.white, 1f)
        }, new[] {
            new GradientAlphaKey(.55f, 0f), new GradientAlphaKey(1f, .13f),
            new GradientAlphaKey(.31f, .53f), new GradientAlphaKey(0f, 1f)
        });
        var fade = plume.colorOverLifetime;
        fade.enabled = true;
        fade.color = gradient;
        var renderer = plume.GetComponent<ParticleSystemRenderer>();
        renderer.renderMode = ParticleSystemRenderMode.Billboard;
        renderer.maxParticleSize = .19f;
        SetupRenderer(renderer, mistMat);
        plume.Play(false);
    }

    void SetField(MeshRenderer view, Material mat, float weight)
    {
        view.enabled = weight > .003f;
        if (!view.enabled) return;
        mat.SetFloat(Amount, weight);
        mat.SetVector(Travel, cameraVelocity);
    }

    public void Tick(Transform car, float speedKmh, float rain, float snow, float skid)
    {
        float dt = Time.deltaTime;
        float mps = Mathf.Abs(speedKmh) / 3.6f;
        Vector3 cameraDelta = transform.position - lastCamera;
        Vector3 carDelta = car.position - lastCar;
        if (!started || carDelta.magnitude > 3f + 100f * dt) {
            // Repositioning at a checkpoint should not lay a streak across the map.
            plume.Clear(false);
            lastCar = car.position;
            carDelta = Vector3.zero;
            cameraVelocity = car.forward * mps;
            started = true;
        } else if (dt > .00001f) {
            Vector3 measured = cameraDelta / dt;
            if (measured.sqrMagnitude > 130f * 130f) measured = car.forward * mps;
            cameraVelocity = Vector3.Lerp(cameraVelocity, measured, 1f - Mathf.Exp(-32f * dt));
        }
        SetField(drops, rainMat, rain);
        SetField(flakes, snowMat, snow);
        float roadSpeed = Mathf.InverseLerp(1.8f, 30f, mps);
        float moisture = Mathf.Clamp01(rain + snow);
        float strength = Mathf.Clamp01(moisture * (.63f + roadSpeed * .37f) + skid * .86f);
        if (strength > .025f && mps > 1.8f && dt > 0f) {
            // Interpolate across the last wheel path so low frame rates and high
            // speed do not turn the spray into regularly spaced clumps.
            float distance = Mathf.Min(carDelta.magnitude, 6f);
            accumulated += (Mathf.Min(.1f, dt) * 32f + distance * 4.5f) * strength;
            int count = (int)accumulated;
            accumulated -= count;
            Vector3 right = car.right, forward = car.forward, up = car.up;
            float direction = Vector3.Dot(carDelta, forward) < 0f ? -1f : 1f;
            Color tint = Color.Lerp(new Color(.51f, .51f, .49f), new Color(.68f, .76f, .81f), moisture);
            tint = Color.Lerp(tint, new Color(.88f,.92f,.98f), snow);
            tint.a = (.125f + .07f * skid) * Mathf.InverseLerp(1.8f, 10f, mps);
            for (int i = 0; i < count; i++) {
                Vector3 p = Vector3.Lerp(lastCar, car.position, (i + Unit()) / count);
                for (int side = -1; side <= 1; side += 2) {
                    var puff = new ParticleSystem.EmitParams {
                        position = p + right * (side * (.73f + .21f * Unit()))
                            - forward * (1.35f + direction * .23f) + up * .09f,
                        velocity = right * (side * (.5f + Unit() * 1.95f))
                            + up * (.42f + Unit() * (1.2f + roadSpeed))
                            + forward * (direction * (.24f * mps - Unit() * 2.1f)),
                        startSize = .47f + Unit() * .93f + .2f * skid,
                        startLifetime = .24f + Unit() * .31f,
                        startColor = tint,
                        rotation = Unit() * 360f
                    };
                    plume.Emit(puff, 1);
                }
            }
        }
        lastCamera = transform.position;
        lastCar = car.position;
    }

    void OnDisable()
    {
        started = false;
        if (drops) drops.enabled = false;
        if (flakes) flakes.enabled = false;
        if (plume) plume.Clear(false);
    }

    void OnDestroy()
    {
        if (drops) Destroy(drops.gameObject);
        if (flakes) Destroy(flakes.gameObject);
        if (plume) Destroy(plume.gameObject);
        Destroy(field);
        Destroy(rainMat);
        Destroy(snowMat);
        Destroy(mistMat);
    }
}
