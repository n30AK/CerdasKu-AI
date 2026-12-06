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

android {
    namespace = "id.cerdasku"
    compileSdk = 35

    defaultConfig {
        applicationId = "id.cerdasku"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "SUPABASE_URL", "\"${escaped(localProperties.getProperty("SUPABASE_URL", "https://fjofliedfngkipqotbhn.supabase.co"))}\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"${escaped(localProperties.getProperty("SUPABASE_ANON_KEY", "sb_publishable_FjkgZ9lcl6BVGARlNKjOHw_Adx3rREZ"))}\"")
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
    debugImplementation("androidx.compose.ui:ui-tooling")
}
