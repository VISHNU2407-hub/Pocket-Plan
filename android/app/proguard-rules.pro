# Keep WorkManager and Room classes so WorkDatabase can be instantiated in release builds
-keep class androidx.work.** { *; }
-dontwarn androidx.work.**

-keep class androidx.room.** { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keepclassmembers class * extends androidx.room.RoomDatabase {
    <init>();
}
-keep class **_Impl {
    <init>();
}
-dontwarn androidx.room.**

# Keep AndroidX Startup initializers
-keep class androidx.startup.** { *; }
-keep class * implements androidx.startup.Initializer { *; }

# Keep HomeWidget & PocketPlan widget/receiver classes
-keep class es.antonborri.home_widget.** { *; }
-keep class com.aitodo.aitodo.** { *; }
-dontwarn es.antonborri.home_widget.**

# Keep receive_sharing_intent
-keep class com.kasem.receive_sharing_intent.** { *; }
-dontwarn com.kasem.receive_sharing_intent.**

# Preserve generic signatures and annotations used by Room/WorkManager reflection
-keepattributes Signature,*Annotation*,InnerClasses,EnclosingMethod
