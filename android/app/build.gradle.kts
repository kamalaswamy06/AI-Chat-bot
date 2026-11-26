// PeerPulse Sync: measures phone screen time per category (Android only) for the PeerPulse study.
// No third-party libraries: only Android framework APIs (UsageStatsManager, JobScheduler, HttpURLConnection).
plugins {
    id("com.android.application")
}

android {
    namespace = "org.peerpulse.sync"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.peerpulse.sync"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        // Pre-filled PeerPulse server. Build with  gradlew assembleDebug -PpeerpulseServer=http://192.168.68.101:3000/api
        // (local network) or the hosted https address for the study. Default 10.0.2.2 = this computer, from the emulator.
        val server = (project.findProperty("peerpulseServer") as String?) ?: "http://10.0.2.2:3000/api"
        buildConfigField("String", "DEFAULT_SERVER", "\"$server\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}
