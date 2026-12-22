Сюда кладётся готовый APK: release/polosa.apk

Сборка (облако Expo, нужен вход в аккаунт Expo):
  cd mobile
  npx eas-cli@latest build -p android --profile preview

Профиль preview собирает именно APK (internal distribution).
Перед сборкой укажите адрес ПК в mobile/eas.json -> build.preview.env.EXPO_PUBLIC_API_URL.
Подробности — в README.md (раздел «Установка приложения на телефон»).
