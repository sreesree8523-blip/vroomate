# Vroomate (friends test)

Direction-based commuter pooling on one Hyderabad corridor: Hafeezpet → Kondapur → Kothaguda → Cyber Towers → Mindspace.

- **App:** React Native (Expo), Android first.
- **Backend:** Supabase project `vroomate` (Mumbai). Database setup lives in `supabase/` (already applied).
- **Builds:** every push to `main` builds an Android APK and publishes it as the `friends-test` release.

## What the friends test covers

Sign up with email and password, set a profile (name, UPI ID, car or bike), go live with "Heading Now" for 15 minutes, request and accept seats, chat and live location during the trip, SOS (calls 112), capped cost share paid by UPI (bikes free), ratings, private reports and commute buddies.

## Not in this build

Auto-split pods, work-email / community / DigiLocker verification, licence and RC checks, iPhone, background location.
