/* ===== A Small World Made for You: texts and settings. Edit the words here. ===== */
/* ===== EDIT ME: photo and texts ===== */
var CFG = {
  photo: PHOTO_DATA, // embedded picture of Aya (to change it, replace PHOTO_DATA or use a file name like "photo.jpg")
  title: "A Small World Made for You",
  subtitle: "It took me a really long time ⏳🥹\nI hope you enjoy it 🎁✨\nI love you 💖 (more than food... almost 🍕😂)",
  startLabel: "Start",
  morningTitle: "Good morning, my shining princess ☀️👑",
  morningText: "It's your birthday 🎂💖\nAnd this is my gift for you 🎁✨\nI hope you like it... Enjoy 🥰",
  morningBtn: "Let's go 💕",
  phoneName: "My Love",
  phoneMessages: [
    "HAPPY BIRTHDAY 🥳💕",
    "ik you can't believe this but yeah i made a whole game just to say hbd and make you smile 🥲💕",
    "you have been the best person ever and I'm so lucky and so happy to have you in my life...🫂💗",
    "go on then you still have a lot to do 🌚💕"
  ],
  photoCaption: "",
  photoText: "You look really lovely 💕 Happy birthday, my dear 🎂\nAnd always remember that I love you so much 💖",
  // More pictures on the back wall (either side of the fireplace sign). Add { img, text } here; each one gets its own frame and its own written text.
  pics: [{ img: PIC_DATA[0], text: "You will always be the prettiest girl ever in my eyes 🥹💖\nand the cutest puppy too 🐶✨" },
    { img: PIC_DATA[1], text: "Always keep smiling, my pretty princess 👑😊\nThat smile really suits your face 💖✨" },
    { img: PIC_DATA[2], text: "I will always fall for those magical eyes of yours 😍✨\nthey are the prettiest thing I have ever seen 💖" }],
  giftTitle: "Happy Birthday, Aya 🎁",
  // Scratch cards (the "My Gifts" page, second screen). Add more cards here: { icon, title, text }
  giftCards: [
    { icon: "🍝", title: "Dinner is on me", text: "A dinner of your choice! I'll cook, and you just relax in the kitchen and keep me company while we spend some time together 🥰 When I'm done I'll serve you, and I'll ask you a thousand times if you like it 😂" },
    { icon: "🛍️", title: "Your choice", text: "Choose whatever you want and I'll buy it for you. I can't say no, so choose wisely :)" },
    { icon: "🎬", title: "Movie night", text: "One movie night: you choose, and I don't complain 🍿" },
    { icon: "🧞", title: "One wish, any wish", text: "Any wish, whatever it is, and I will make it come true ✨" }
  ],
  // Memory jar (the "My Gifts" page). Add more notes here: { icon, title, text }
  memories: [
    { icon: "🏡", title: "Our first days", text: "Do you remember our first days together? Back then I still couldn't believe I was lucky enough to have someone like you in my life. Someone exactly like you, the way you were, the way you still are, and the way you'll always be: my home 🏡💖 And how you stayed with me through the happiest times and through the worst ones too..." },
    { icon: "📞", title: "Our first call", text: "Do you remember the first time we ever had a call? 😂 We were both so shy, and we had no idea how to talk to each other, but the happiness was killing us, because we were finally calling, hearing each other's voices, laughing, everything 😂💕" },
    { icon: "🎂", title: "My first birthday", text: "I remember how you celebrated my birthday for the first time ever... I cried that night, but they were happy tears 🥹 It was the first time I celebrated my birthday and was truly happy about it, with someone who really cares about me and truly loves me 💖" }
  ],
  letterTitle: "HAAAPPPPYYYY BIRTHDAY MY BABYYY 🥳🥳 !!!",
  letter: [
    "My love, you are the truest thing I have ever known 💖 Real love isn’t only the sweet days, it is choosing each other again and again, on the easy mornings and on the heavy ones 🌅🫶 and I choose you, today, tomorrow, and every day after that ♾️💍",
    "With you I learned that love is patience, honesty, laughter, and holding on tight when everything is shaking 🤲✨ You are my home, my peace, my best friend, and my favorite person in the whole world 🏡🌍💕",
    "I promise to stand beside you in your happiest moments 🥳 and to hold on to you even harder in the hardest ones, when staying is the hardest part 🫂💗 I will keep loving you, keep learning you, and keep making you smile for the rest of my life 😊🌹 Happy birthday, my heart 🎂💘"
  ],
  letterEnd: "With all my love, your lovely husband :) 💍💕",
  wallTitle: "Happy Birthday", wallSub: "Aya", // text of the sign above the fireplace
  birthdaySong: "assets/audio/birthday.mp3", // your recorded happy birthday song (plays before the candles). Empty = skipped
  wakeMusic: "assets/audio/hers-harvey.mp3", // DEFAULT main theme: plays from the wake-up scene through the whole game (phone, picture, gift) until she picks her own TV song
  tvTitle: "Our Playlist 🎵",
  // Songs for the TV. Set src to a file name next to this html (e.g. "song1.mp3"). Empty src = shown as "Coming soon".
  songs: [
    { title: "Her's - Harvey", artist: "", src: "assets/audio/hers-harvey.mp3" },
    { title: "A Thousand Years", artist: "", src: "assets/audio/wake.mp3" },
    { title: "Raindance - Dave", artist: "", src: "assets/audio/raindance-dave.mp3" },
    { title: "Lovesong", artist: "", src: "assets/audio/lovesong.mp3" },
    { title: "Ma Meilleure Ennemie", artist: "", src: "assets/audio/ma-meilleure-ennemie.mp3" }
  ],
  finaleTitle: "Happy Birthday, my love 🎂💕",
  finaleText: "You ate the whole cake... I'm not even surprised 😂 I love you, Aya 💖 Now the whole little world is yours: explore every corner, enjoy it, and stay as long as you like 🏡✨",
  snowmanDoneText: "⛄ Your snowman is ready! 💖", // message shown when she finishes dressing the snowman
  cineFireText: "Your little world is ready 💖", // caption in the fireplace scene (after "Let's go")
  cineSwingText: "One last thing… 🎠", // caption in the garden fly-over (after the snowman is dressed)
  skyLine1: "Happy birthday, my love.", skyLine2: "I love you so much." // the words written by the fireworks
};
