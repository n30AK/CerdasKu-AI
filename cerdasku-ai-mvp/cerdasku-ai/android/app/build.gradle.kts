import java.util.Base64
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}
fun escaped(value: String): String = value.replace("\\", "\\\\").replace("\"", "\\\"")


// This value is public in the APK. Reject the common secret-key formats even
// when accidentally supplied through local.properties; RLS protects data.
val publicProjectKey = localProperties.getProperty("SUPABASE_ANON_KEY", "sb_publishable_FjkgZ9lcl6BVGARlNKjOHw_Adx3rREZ")
val jwtPayload = runCatching {
    String(Base64.getUrlDecoder().decode(publicProjectKey.split('.').getOrNull(1) ?: ""), Charsets.UTF_8)
}.getOrDefault("")
require(!publicProjectKey.startsWith("sb_secret_") && !Regex("\"role\"\\s*:\\s*\"service_role\"").containsMatchIn(jwtPayload)) {
    "SUPABASE_ANON_KEY must be a public publishable/anon key, never a service-role or secret key."
}

android {
    namespace = "id.cerdasku"
    compileSdk = 35

    defaultConfig {
        applicationId = "id.cerdasku"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "0.2.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "SUPABASE_URL", "\"${escaped(localProperties.getProperty("SUPABASE_URL", "https://fjofliedfngkipqotbhn.supabase.co"))}\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"${escaped(publicProjectKey)}\"")
    }

    // Bundle the same catalogue and recording manifest used by the offline web demo.
    sourceSets.getByName("main").assets.srcDir(rootProject.file("../content"))
    // MediaPlayer.openFd needs the bundled recordings stored uncompressed in the APK.
    androidResources { noCompress += listOf("mp3", "wav", "ogg", "m4a", "aac", "flac") }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(platform("androidx.compose:compose-bom:2024.12.01"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
