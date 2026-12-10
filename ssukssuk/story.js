/* 쑥쑥 마을 1장 「우리 집 토요일 아침」: 상황 카드와 진행 규칙.
 * 화면과 분리된 순수 데이터·함수라서 테스트하고, 나중에 다른 플랫폼으로 그대로 옮길 수 있다.
 *
 * 문장 규칙
 *   {me} {adult} {adult2} {sib}      이름
 *   {adult:가} {sib:를} {me:아} ...   받침에 맞춰 조사를 붙인다
 *   {h1:웃었어요|웃으셨어요}           {adult}가 할머니·할아버지면 높임말(h2는 {adult2})
 *   {sibIntro}                        외동이면 "사촌 동생이 놀러 왔어요. "
 */
(() => {
  'use strict';

  const KINDS = {
    safety: { label: '안전', leaf: 'safety' },
    manner: { label: '예절', leaf: 'manner' },
    heart: { label: '마음', leaf: 'heart' },
    feeling: { label: '마음 알기', leaf: 'heart' }
  };
  const LEAVES = { safety: '안전', manner: '예절', heart: '마음' };
  const ADULTS = { mom: '엄마', dad: '아빠', grandma: '할머니', grandpa: '할아버지' };
  const ADULT_ORDER = ['mom', 'dad', 'grandma', 'grandpa'];
  const HONOR = new Set(['grandma', 'grandpa']);
  const OLDER_TITLES = ['형', '오빠', '누나', '언니'];

  const MOMENTS = [
    {
      id: 'wake', room: 'bedroom', place: '내 방', spot: 'bed', auto: true, time: '오전 7:00', title: '잘 잤니?',
      cast: { adult: 'bedroomDoor', adult2: 'stove', sib: 'livingPlay' },
      props: { puddle: true },
      arrive: '토요일 아침이에요. {adult:가} 방에 {h1:들어왔어요|들어오셨어요}. "{me:아}, 잘 잤니?"',
      arriveShort: '{adult:가} "{me:아}, 잘 잤니?" 하고 {h1:물어요|물으세요}.',
      steps: [{
        id: 'greet', kind: 'manner', mode: 'carry', title: '아침 인사',
        ask: { little: '뭐라고 할까?', big: '{adult}{h1:에게|께} 뭐라고 말할까?' },
        choices: [
          { id: 'hello', icon: '🙇', short: '인사하기', text: '"안녕히 주무셨어요?" 하고 인사해요', good: true,
            say: '{adult:가} 활짝 {h1:웃었어요|웃으셨어요}. "우리 {me}도 잘 잤구나!"',
            emote: { who: 'adult', e: '😊' }, fx: { rel: { adult: 1 }, flag: 'greeted' } },
          { id: 'hide', icon: '🙈', short: '이불 속에 숨기', text: '대답하지 않고 이불 속에 숨어요', good: false,
            say: '대답이 없어서 {adult:는} 조금 {h1:서운했어요|서운하셨어요}.', emote: { who: 'adult', e: '😕' } },
          { id: 'grumpy', bands: ['big'], icon: '😫', short: '짜증 내기', text: '"아, 졸려! 나가!" 하고 짜증을 내요', good: false,
            say: '{adult:가} 깜짝 {h1:놀랐어요|놀라셨어요}. 졸려도 짜증 섞인 말은 듣는 사람을 속상하게 해요.', emote: { who: 'adult', e: '😢' } }
        ],
        repair: {
          ask: '지금이라도 인사해 볼까?', askShort: '인사해 볼까?',
          choices: [{ id: 'hello-again', icon: '🙇', short: '인사하기', text: '"안녕히 주무셨어요?" 하고 인사해요', good: true,
            say: '{adult:가} "인사해 줘서 고마워" 하고 꼭 {h1:안아 줬어요|안아 주셨어요}.',
            emote: { who: 'adult', e: '🤗' }, fx: { rel: { adult: 1 }, flag: 'greeted' } }]
        },
        why: '아침에 먼저 인사하면 나도, 가족도 기분 좋게 하루를 시작해요.',
        tip: '내일 아침 아이가 먼저 인사하면 안아 주며 “인사해 줘서 기분이 좋아”라고 말해 주세요.'
      }]
    },
    {
      id: 'bathroom', room: 'bathroom', place: '화장실', spot: 'bathDoor', time: '오전 7:10', title: '미끄러운 화장실',
      go: '세수하러 화장실에 가 볼까?',
      arrive: '화장실 바닥에 물이 고여 있어요. 반짝반짝, 미끄러워 보여요.',
      steps: [{
        id: 'floor', kind: 'safety', mode: 'rewind', title: '젖은 화장실 바닥',
        ask: { little: '어떻게 들어갈까?', big: '젖은 바닥을 어떻게 지나갈까?' },
        choices: [
          { id: 'run', icon: '🏃', short: '뛰어가기', text: '신나게 뛰어 들어가요', good: false,
            say: '잠깐 멈춤! 젖은 바닥에서 뛰면 미끄러져 넘어질 수 있어요. 머리를 부딪칠 수도 있어요.' },
          { id: 'slow', icon: '🐢', short: '천천히 걷기', text: '조심조심 천천히 걸어가요', good: true,
            say: '조심조심! 넘어지지 않고 세면대까지 왔어요.', move: 'sinkFront' },
          { id: 'tell', icon: '📣', short: '어른에게 알리기', text: '{adult}{h1:에게|께} 바닥이 젖었다고 알려요', good: true,
            say: '{adult:가} 바닥을 {h1:닦아 줬어요|닦아 주셨어요}. 이제 가족 모두 안전해요!',
            emote: { who: 'adult', e: '👍' }, fx: { flag: 'told', prop: { puddle: false } }, move: 'sinkFront', come: { who: 'adult', to: 'bathHelp' } }
        ],
        why: '화장실 바닥은 물 때문에 미끄러워요. 화장실에서는 언제나 천천히 걸어요.',
        tip: '목욕할 때 “화장실에서는 어떻게 걸을까?” 하고 물어봐 주세요.'
      }, {
        id: 'water', kind: 'safety', mode: 'rewind', title: '세수할 물 틀기', askShort: '물은 어느 쪽?',
        ask: { little: '물은 어느 쪽으로 틀까?', big: '세수할 물을 틀어요. 수도꼭지를 어느 쪽으로 돌릴까?' },
        choices: [
          { id: 'hot', icon: '🔴', short: '빨간 쪽 끝까지', text: '빨간 쪽으로 끝까지 돌려요', good: false,
            say: '잠깐 멈춤! 빨간 쪽은 뜨거운 물이에요. 끝까지 돌리면 손을 델 수 있어요.' },
          { id: 'cool', icon: '🔵', short: '파란 쪽부터', text: '파란 쪽부터 틀고 손끝으로 온도를 확인해요', good: true,
            say: '손끝으로 먼저 확인하고, 시원한 물로 깨끗하게 세수했어요!' },
          { id: 'ask', icon: '🙋', short: '도와 달라고 하기', text: '{adult}{h1:에게|께} 물 온도를 맞춰 달라고 해요', good: true,
            say: '{adult:가} 따뜻한 물을 알맞게 {h1:맞춰 줬어요|맞춰 주셨어요}.', come: { who: 'adult', to: 'bathHelp' } }
        ],
        why: '빨간색은 뜨거운 물, 파란색은 차가운 물이에요. 물은 손끝으로 먼저 확인해요.',
        tip: '세면대에서 빨간색과 파란색이 무엇을 뜻하는지 함께 확인해 보세요.'
      }]
    },
    {
      id: 'kitchen', room: 'kitchen', place: '부엌', spot: 'kitchenIn', time: '오전 7:30', title: '보글보글 냄비',
      go: '배가 꼬르륵! 부엌에 가 볼까?',
      cast: { adult2: 'stove' }, props: { steam: true },
      arrive: '{adult2:가} 가스레인지에서 국을 {h2:끓이고 있어요|끓이고 계세요}. 냄비에서 김이 모락모락 나요.',
      steps: [{
        id: 'pot', kind: 'safety', mode: 'rewind', title: '끓고 있는 냄비', askShort: '뜨거운 냄비, 어떻게 할까?',
        ask: { little: '냄비가 궁금해요. 어떻게 할까?', big: '보글보글 냄비 속이 궁금해요. 어떻게 할까?' },
        choices: [
          { id: 'touch', icon: '✋', short: '만져 보기', text: '까치발을 들고 냄비를 만져 봐요', good: false,
            say: '잠깐 멈춤! 끓는 냄비는 아주 뜨거워요. 손이 닿거나 냄비가 쏟아지면 크게 델 수 있어요.' },
          { id: 'wait', icon: '🪑', short: '떨어져서 기다리기', text: '가스레인지에서 떨어져 식탁에서 기다려요', good: true,
            say: '뜨거운 곳에서 떨어져 기다렸어요. {adult2:가} "기다려 줘서 고마워!" 하고 {h2:웃었어요|웃으셨어요}.',
            emote: { who: 'adult2', e: '😊' } },
          { id: 'help', bands: ['big'], icon: '🥄', short: '수저 놓기', text: '"도와드릴까요?" 하고 식탁에 수저를 놓아요', good: true,
            say: '{adult2:가} "정말 고마워!" 하고 {h2:좋아했어요|좋아하셨어요}. 불 가까이 가지 않고도 도울 수 있어요.',
            emote: { who: 'adult2', e: '🥰' }, fx: { rel: { adult2: 1 }, flag: 'helped' } }
        ],
        why: '불과 뜨거운 냄비 가까이에는 가지 않아요. 뜨거운 것은 어른이 옮겨요.',
        tip: '요리할 때 아이가 서 있어도 되는 “안전 자리”를 함께 정해 보세요.'
      }]
    },
    {
      id: 'table', room: 'kitchen', place: '식탁', spot: 'seat', time: '오전 7:40', title: '맛있는 아침밥',
      go: '밥이 다 됐대요! 식탁 의자에 앉아 볼까?',
      cast: { adult2: 'tableSide' }, props: { steam: false, meal: true },
      arrive: [
        { when: { flag: 'helped' }, text: '수저를 놓아 준 덕분에 밥상이 금방 차려졌어요. 맛있는 냄새가 나요.' },
        { text: '밥상이 차려졌어요. 맛있는 냄새가 나요.' }
      ],
      steps: [{
        id: 'thanks', kind: 'manner', mode: 'carry', title: '밥 먹기 전 인사', askShort: '먹기 전에 뭐라고 할까?',
        ask: '밥 먹기 전에 뭐라고 할까?',
        choices: [
          { id: 'thanks', icon: '🙏', short: '"잘 먹겠습니다!"', text: '"잘 먹겠습니다!" 하고 말해요', good: true,
            say: '{adult2:가} "맛있게 먹어!" 하고 {h2:웃었어요|웃으셨어요}.', emote: { who: 'adult2', e: '😊' }, fx: { rel: { adult2: 1 } } },
          { id: 'silent', icon: '🍚', short: '말없이 먹기', text: '아무 말 없이 바로 먹어요', good: false,
            say: '{adult2:는} 조금 {h2:아쉬워했어요|아쉬워하셨어요}.', emote: { who: 'adult2', e: '😕' } }
        ],
        repair: {
          ask: '지금이라도 말해 볼까?', askShort: '말해 볼까?',
          choices: [{ id: 'thanks-again', icon: '🙏', short: '"잘 먹겠습니다!"', text: '"잘 먹겠습니다!" 하고 말해요', good: true,
            say: '{adult2:가} "맛있게 먹어!" 하고 {h2:웃었어요|웃으셨어요}.', emote: { who: 'adult2', e: '😊' } }]
        },
        why: '“잘 먹겠습니다”는 음식을 만든 사람에게 고마운 마음을 전하는 말이에요.',
        tip: '식사 전에 가족이 다 같이 “잘 먹겠습니다”를 말해 보세요.'
      }, {
        id: 'veggie', kind: 'manner', mode: 'carry', title: '싫어하는 반찬', askShort: '싫은 반찬, 어떻게 할까?',
        ask: { little: '앗, 싫어하는 브로콜리가 있어요! 어떻게 할까?', big: '앗, 싫어하는 브로콜리가 접시에 있어요! 어떻게 할까?' },
        choices: [
          { id: 'throw', icon: '🙅', short: '바닥에 던지기', text: '브로콜리를 바닥에 던져요', good: false,
            say: '브로콜리가 바닥으로 데굴데굴. {adult2:가} {h2:속상해해요|속상해하세요}.', emote: { who: 'adult2', e: '😢' } },
          { id: 'try', icon: '😋', short: '한 입 먹어 보기', text: '용기 내서 한 입만 먹어 봐요', good: true,
            say: '용기 내서 한 입! 생각보다 고소한 맛이에요.', emote: { who: 'me', e: '😋' } },
          { id: 'words', bands: ['big'], icon: '🗣️', short: '말로 부탁하기', text: '"브로콜리는 조금만 주세요" 하고 말해요', good: true,
            say: '{adult2:가} "말해 줘서 고마워" 하고 조금만 {h2:덜어 줬어요|덜어 주셨어요}.', emote: { who: 'adult2', e: '🙂' } }
        ],
        repair: {
          ask: '바닥에 떨어진 브로콜리를 어떻게 할까?', askShort: '브로콜리, 어떻게 할까?',
          choices: [{ id: 'clean', icon: '🧹', short: '줍고 사과하기', text: '브로콜리를 주워 치우고 "죄송해요" 해요', good: true,
            say: '{adult2:가} "괜찮아. 다음엔 말로 해 줘" 하고 {h2:말했어요|말씀하셨어요}.', emote: { who: 'adult2', e: '🙂' } }]
        },
        why: '싫은 음식이 있으면 던지지 않고 말로 말해요. 조금씩 먹어 보면 좋아질 수도 있어요.',
        tip: '아이가 “조금만 주세요”라고 말로 표현하면 그 말 자체를 칭찬해 주세요.'
      }]
    },
    {
      id: 'blocks', room: 'living', place: '거실', spot: 'blocks', time: '오전 8:10', title: '와르르 블록 탑',
      go: '배부르게 잘 먹었어요! 거실에서 블록 놀이를 해 볼까?',
      cast: { sib: 'livingNear', adult: 'sofaSide' }, props: { meal: false, tower: 'up' },
      arrive: '{sibIntro}블록으로 높은 탑을 쌓았어요. 그런데 {sib:가} 달려와서 탑을 와르르 무너뜨렸어요!',
      arriveShort: '{sib:가} 내 탑을 와르르 무너뜨렸어요!',
      onArrive: { prop: { tower: 'down' }, emote: { who: 'sib', e: '😝' } },
      steps: [{
        id: 'feel', kind: 'feeling', title: '내 마음 알아차리기', askShort: '지금 내 마음은?',
        ask: '지금 내 마음은 어떨까?',
        choices: [
          { id: 'angry', icon: '😠', short: '화나요', feel: true,
            say: '화가 나는 건 당연해요. 마음에는 잘못이 없어요. 중요한 건 그다음에 어떻게 하느냐예요.' },
          { id: 'sad', icon: '😢', short: '슬퍼요', feel: true,
            say: '열심히 쌓은 탑이라 슬플 수 있어요. 마음에는 잘못이 없어요. 중요한 건 그다음에 어떻게 하느냐예요.' },
          { id: 'shock', icon: '😲', short: '놀랐어요', feel: true,
            say: '갑자기 무너져서 깜짝 놀랐구나. 마음에는 잘못이 없어요. 중요한 건 그다음에 어떻게 하느냐예요.' },
          { id: 'fine', bands: ['big'], icon: '🙂', short: '괜찮아요', feel: true,
            say: '괜찮다니 마음이 넓구나! 그래도 속상할 땐 참지 않고 말해도 괜찮아요.' }
        ],
        tip: '“화났구나”, “속상했구나”처럼 아이의 마음에 이름을 붙여 주세요. 마음을 인정받으면 행동을 고르기 쉬워져요.'
      }, {
        id: 'act', kind: 'heart', mode: 'carry', title: '화가 났을 때', repairedBy: 'sorry', askShort: '화가 나요. 어떻게 할까?',
        ask: '{sib:가} 탑을 무너뜨렸어요. 어떻게 할까?',
        choices: [
          { id: 'push', icon: '👊', short: '밀어 버리기', text: '{sib:를} 세게 밀어요', good: false,
            say: '{sib:가} 넘어져서 울음을 터뜨렸어요. 내 마음도 더 무거워졌어요.',
            emote: { who: 'sib', e: '😭' }, fx: { rel: { sib: -2 }, flag: 'hurt' } },
          { id: 'yell', bands: ['big'], icon: '📢', short: '소리 지르기', text: '"저리 가!" 하고 소리를 질러요', good: false,
            say: '{sib:가} 깜짝 놀라 울먹여요. 큰 소리도 마음을 아프게 해요.',
            emote: { who: 'sib', e: '😢' }, fx: { rel: { sib: -1 }, flag: 'hurt' } },
          { id: 'breathe', icon: '🌬️', short: '숨 쉬고 말하기', text: '숨을 크게 쉬고 "하지 마, 속상해!" 하고 말해요', good: true, breath: true,
            say: '{sib:가} "미안해…" 하고 사과했어요.', emote: { who: 'sib', e: '🥺' }, fx: { rel: { sib: 1 }, flag: 'calm' } },
          { id: 'help', icon: '🙋', short: '어른 부르기', text: '{adult}{h1:에게|께} 도와 달라고 해요', good: true,
            say: '{adult:가} {h1:와서|오셔서} 둘의 이야기를 들어 {h1:줬어요|주셨어요}. {sib:가} "미안해" 하고 사과했어요.',
            emote: { who: 'adult', e: '🤝' }, fx: { flag: 'calm' }, come: { who: 'adult', to: 'blocksAdult' } }
        ],
        why: '화가 나도 때리거나 밀지 않아요. 숨을 크게 쉬고 말로 하거나, 어른에게 도움을 청해요.',
        tip: '화가 날 때 함께 “꽃 냄새 맡고(들이쉬기), 촛불 끄기(내쉬기)” 숨 쉬기를 연습해 보세요.'
      }]
    },
    {
      id: 'together', room: 'living', place: '거실', spot: 'blocks', auto: true, time: '오전 8:20', title: '다시 사이좋게',
      arrive: [
        { when: { flag: 'hurt' }, text: '{sib:가} 아직 훌쩍훌쩍 울고 있어요.' },
        { text: '{sib:가} "같이 탑 쌓을래?" 하고 물어요.' }
      ],
      steps: [{
        id: 'sorry', when: { flag: 'hurt' }, kind: 'heart', mode: 'carry', title: '사과하기', askShort: '{sib}에게 어떻게 할까?',
        ask: '{sib:가} 많이 속상해 보여요. 어떻게 할까?',
        choices: [
          { id: 'apologize', icon: '🙇', short: '사과하기', text: '"미안해. 다음엔 말로 할게" 하고 사과해요', good: true,
            say: '{sib:가} 눈물을 닦고 고개를 끄덕였어요. 내 마음도 한결 가벼워졌어요.',
            emote: { who: 'sib', e: '🙂' }, fx: { rel: { sib: 2 }, flag: 'apologized' } },
          { id: 'ignore', icon: '🚶', short: '모른 척하기', text: '모른 척하고 다른 곳으로 가요', good: false,
            say: '{sib:는} 계속 속상해요. 내 마음도 계속 무거워요.', emote: { who: 'sib', e: '😞' } }
        ],
        repair: {
          ask: '사과는 언제 해도 늦지 않아요. 지금 해 볼까?', askShort: '지금 사과해 볼까?',
          choices: [{ id: 'apologize-again', icon: '🙇', short: '사과하기', text: '"아까는 미안해. 다음엔 말로 할게" 하고 사과해요', good: true,
            say: '{sib:가} 눈물을 닦고 고개를 끄덕였어요. 내 마음도 한결 가벼워졌어요.',
            emote: { who: 'sib', e: '🙂' }, fx: { rel: { sib: 2 }, flag: 'apologized' } }]
        },
        why: '실수했을 때 진심으로 사과하면 다시 사이좋게 지낼 수 있어요.',
        tip: '어른이 먼저 “아까 큰 소리 내서 미안해”처럼 사과하는 모습을 보여 주세요.'
      }, {
        id: 'share', kind: 'heart', mode: 'carry', title: '함께 놀기', askShort: '뭐라고 대답할까?',
        ask: [
          { when: { flag: 'hurt' }, text: '{sib:가} "우리 같이 다시 쌓을래?" 하고 물어요. 어떻게 대답할까?' },
          { text: '어떻게 대답할까?' }
        ],
        choices: [
          { id: 'together', icon: '🧱', short: '같이 쌓기', text: '"좋아! 블록 나눠 줄게" 하고 같이 쌓아요', good: true,
            say: '둘이 힘을 합쳐 아까보다 더 높은 탑을 쌓았어요!',
            emote: { who: 'sib', e: '😄' }, fx: { rel: { sib: 1 }, prop: { tower: 'big' } } },
          { id: 'mine', icon: '🙅', short: '혼자 놀기', text: '"싫어, 내 블록이야!" 하고 혼자 놀아요', good: false,
            say: '{sib:가} 시무룩해져서 구석에 앉았어요.', emote: { who: 'sib', e: '😔' } }
        ],
        repair: {
          ask: '{sib}에게 블록을 나눠 줄까?',
          choices: [{ id: 'share-again', icon: '🧱', short: '나눠 주기', text: '블록을 나눠 주고 같이 쌓아요', good: true,
            say: '{sib:가} 활짝 웃었어요. 같이 하니 탑이 더 높아졌어요!',
            emote: { who: 'sib', e: '😄' }, fx: { rel: { sib: 1 }, prop: { tower: 'big' } } }]
        },
        why: '함께 나누면 놀이가 더 즐거워져요.',
        tip: '형제가 같이 놀 때 “블록을 나눠 줘서 고마워”처럼 구체적으로 칭찬해 주세요.'
      }]
    },
    {
      id: 'tv', room: 'living', place: '소파', spot: 'sofa', time: '오전 9:00', title: 'TV 그만 볼 시간',
      go: '이제 소파에서 쉬어 볼까? 약속한 만큼 TV를 볼 시간이에요.',
      cast: { adult: 'tvSide' }, props: { tv: true },
      arrive: '재미있는 만화를 보고 있어요. {adult:가} "약속한 시간이 끝났어. 이제 끄자" 하고 {h1:말해요|말씀하세요}.',
      arriveShort: '{adult:가} "이제 TV 끄자" 하고 {h1:말해요|말씀하세요}.',
      steps: [{
        id: 'off', kind: 'heart', mode: 'carry', title: 'TV 끄기 약속', askShort: 'TV, 어떻게 할까?',
        ask: { little: '더 보고 싶어요! 어떻게 할까?', big: '더 보고 싶어서 속상해요. 어떻게 할까?' },
        choices: [
          { id: 'throw', icon: '😤', short: '리모컨 던지기', text: '리모컨을 던지고 소리를 질러요', good: false,
            say: '리모컨이 바닥에 쾅! {adult:가} {h1:슬퍼 보여요|슬퍼하세요}. 던진 물건에 누가 다칠 수도 있어요.',
            emote: { who: 'adult', e: '😢' } },
          { id: 'okay', icon: '🙆', short: '"알겠어요" 하고 끄기', text: '"알겠어요" 하고 TV를 꺼요', good: true,
            say: '{adult:가} "약속을 지켜 줘서 고마워!" 하고 {h1:안아 줬어요|안아 주셨어요}.',
            emote: { who: 'adult', e: '🤗' }, fx: { rel: { adult: 1 }, prop: { tv: false } } },
          { id: 'deal', bands: ['big'], icon: '🤝', short: '말로 부탁하기', text: '"이것만 끝까지 보고 끌게요" 하고 부탁해요', good: true,
            say: '{adult:가} "좋아, 이번 이야기까지만!" 하고 {h1:약속했어요|약속하셨어요}. 이야기가 끝나자 스스로 TV를 껐어요.',
            emote: { who: 'adult', e: '👍' }, fx: { rel: { adult: 1 }, prop: { tv: false } } }
        ],
        repair: {
          ask: '속상한 마음을 말로 해 볼까?', askShort: '말로 해 볼까?',
          choices: [{ id: 'words', icon: '💬', short: '말로 하기', text: '"더 보고 싶어서 속상했어요. 죄송해요" 하고 TV를 꺼요', good: true,
            say: '{adult:가} "속상한 마음을 말해 줘서 고마워" 하고 {h1:안아 줬어요|안아 주셨어요}.',
            emote: { who: 'adult', e: '🤗' }, fx: { prop: { tv: false } } }]
        },
        why: '속상한 마음은 물건을 던지지 않고 말로 표현해요. 약속을 지키면 다음에 더 믿어 줘요.',
        tip: 'TV를 켜기 전에 “몇 편까지” 먼저 약속하면 끄는 순간이 쉬워져요.'
      }]
    },
    {
      id: 'door', room: 'entrance', place: '현관', spot: 'entry', time: '오전 9:30', title: '띵동! 누구세요?',
      go: '띵동! 현관에서 벨이 울려요. 현관에 가 볼까?',
      cast: { adult: 'kitchenSink', adult2: 'kitchenBack' }, props: { tv: false, ring: true },
      arrive: '문밖에서 모르는 사람이 "택배 왔어요! 문 좀 열어 줄래?" 하고 말해요. {adult:는} 부엌에서 설거지를 하고 {h1:있어요|계세요}.',
      steps: [{
        id: 'stranger', kind: 'safety', mode: 'rewind', title: '모르는 사람이 문을 열어 달라고 할 때',
        ask: { little: '문을 열어 줄까?', big: '모르는 사람이 문을 열어 달래요. 어떻게 할까?' },
        choices: [
          { id: 'open', icon: '🚪', short: '문 열어 주기', text: '혼자 문을 열어 줘요', good: false,
            say: '잠깐 멈춤! 모르는 사람에게는 혼자 문을 열어 주지 않아요. 택배라고 해도 마찬가지예요.' },
          { id: 'alone', bands: ['big'], icon: '🗨️', short: '"어른 없어요"', text: '"지금 집에 {adult} {h1:없어요|안 계세요}" 하고 대답해요', good: false,
            say: '잠깐 멈춤! 집에 어른이 없다고 말하면 위험할 수 있어요. 문을 열지 말고 어른을 불러요.' },
          { id: 'call', icon: '🙋', short: '어른 부르기', text: '문을 열지 않고 {adult}{h1:에게|께} 알려요', good: true,
            say: '{adult:가} {h1:와서|오셔서} 확인하고 "택배는 문 앞에 두고 가 주세요" 하고 {h1:말했어요|말씀하셨어요}.',
            emote: { who: 'adult', e: '👍' }, fx: { prop: { ring: false } }, come: { who: 'adult', to: 'doorSide' } }
        ],
        why: '모르는 사람이 문을 열어 달라고 하면 혼자 열지 않고 꼭 어른을 불러요.',
        tip: '“가족이 아닌 사람이 벨을 누르면 어떻게 할까?” 우리 집 규칙을 함께 정해 보세요.'
      }],
      after: '오늘 아침 이야기가 모두 끝났어요!'
    }
  ];

  // 집 안 물건을 누르면 쑥이가 짧게 알려 주는 말.
  const OBJECT_LINES = {
    bed: '폭신한 내 침대예요. 침대 위에서 뛰면 떨어질 수 있어요.',
    desk: '내 책상이에요. 연필은 뾰족해서 들고 뛰지 않아요.',
    toybox: '장난감 상자예요. 다 놀고 나면 여기에 정리해요.',
    tub: '욕조예요. 물이 있을 때는 꼭 어른과 함께해요.',
    toilet: '변기예요. 볼일을 보고 나면 물을 내리고 손을 씻어요.',
    sink: '세면대예요. 빨간 쪽은 뜨거운 물, 파란 쪽은 차가운 물이에요.',
    stove: '가스레인지예요. 불은 어른만 켜요.',
    ksink: '설거지하는 곳이에요. 칼이 있을 수 있으니 손을 넣지 않아요.',
    counter: '조리대예요. 칼과 가위는 어른이 써요.',
    fridge: '냉장고예요. 문을 열었으면 꼭 닫아요.',
    table: '식탁이에요. 밥은 자리에 앉아서 먹어요.',
    tv: 'TV예요. 너무 가까이서 보면 눈이 아파요.',
    sofa: '소파예요. 소파 위에서 뛰면 떨어질 수 있어요.',
    plant: '화분이에요. 물을 주면 쑥쑥 자라요. 흙은 먹으면 안 돼요.',
    shoes: '신발장이에요. 신발은 가지런히 정리해요.',
    window: '창문이에요. 창문 밖으로 몸을 내밀면 정말 위험해요.',
    outlet: '콘센트예요. 손가락이나 젓가락을 넣으면 절대 안 돼요.',
    door: '현관문이에요. 문은 어른과 함께 열어요.'
  };
  const PERSON_LINES = {
    adult: '"{me:아}, 오늘도 즐겁게 지내자!"',
    sib: '{sib:가} 방긋 웃어요.'
  };

  /* ---------- 이름과 조사 ---------- */
  const PAIRS = { 이: ['이', '가'], 가: ['이', '가'], 은: ['은', '는'], 는: ['은', '는'], 을: ['을', '를'], 를: ['을', '를'],
    과: ['과', '와'], 와: ['과', '와'], 아: ['아', '야'], 야: ['아', '야'], 이랑: ['이랑', '랑'], 랑: ['이랑', '랑'],
    으로: ['으로', '로'], 로: ['으로', '로'] };
  function batchim(word) {
    const code = String(word).trim().slice(-1).charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return null;
    return code % 28;
  }
  function josa(word, marker) {
    const pair = PAIRS[marker];
    if (!pair) return marker;
    const final = batchim(word);
    if (final === null) return pair[0].length > 1 ? `(${pair[0].slice(0, 1)})${pair[1]}` : `${pair[0]}(${pair[1]})`;
    if (pair[1] === '로') return final === 0 || final === 8 ? '로' : '으로';
    return final === 0 ? pair[1] : pair[0];
  }

  function band(profile) { return profile?.age >= 7 ? 'big' : 'little'; }

  function cleanName(value, fallback, max = 8) {
    const text = String(value ?? '').replace(/[<>{}"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
    return text || fallback;
  }

  function cast(profile) {
    const adults = ADULT_ORDER.filter(id => profile?.adults?.includes(id));
    if (!adults.length) adults.push('mom');
    const visitor = !['younger', 'older'].includes(profile?.sib);
    const sib = visitor ? '사촌 동생'
      : cleanName(profile.sibName, profile.sib === 'older' ? '형' : '동생');
    return {
      me: cleanName(profile?.nick, '친구'), adultId: adults[0], adult2Id: adults[1] || adults[0],
      adult: ADULTS[adults[0]], adult2: ADULTS[adults[1] || adults[0]],
      h1: HONOR.has(adults[0]), h2: HONOR.has(adults[1] || adults[0]),
      sib, sibKind: visitor ? 'visitor' : profile.sib, sibIntro: visitor ? '사촌 동생이 놀러 왔어요. ' : ''
    };
  }

  function fill(text, ctx) {
    return String(text ?? '').replace(/\{(\w+)(?::([^}]*))?\}/g, (whole, key, arg) => {
      if (key === 'h1' || key === 'h2') {
        const [plain, honor = plain] = String(arg ?? '').split('|');
        return ctx[key] ? honor : plain;
      }
      if (!Object.hasOwn(ctx, key)) return whole;
      const word = String(ctx[key]);
      return arg ? word + josa(word, arg) : word;
    });
  }

  /* ---------- 진행 규칙 ---------- */
  function test(when, run) {
    if (!when) return true;
    if (when.flag && !run.flags[when.flag]) return false;
    if (when.not && run.flags[when.not]) return false;
    return true;
  }
  function inBand(item, level) { return !item.bands || item.bands.includes(level); }
  // Young children see one sentence, not a paragraph: the first full sentence, skipping
  // "잠깐 멈춤!" (the banner already says it) and short cheers. Quoted speech stays whole.
  function sentences(text) {
    const out = []; let cur = '', quoted = false;
    for (const ch of String(text || '')) {
      cur += ch;
      if (ch === '"' ) quoted = !quoted;
      else if (ch === '“') quoted = true;
      else if (ch === '”') quoted = false;
      else if (!quoted && /[.!?…]/.test(ch)) { out.push(cur.trim()); cur = ''; }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function brief(text) {
    const list = sentences(text).filter(t => !/^잠깐 멈춤/.test(t));
    // A full sentence ("…했어요.", "…이에요!") rather than a cheer ("조심조심!", "용기 내서 한 입!").
    return list.find(t => /(요|다|구나|네)[.!?…]?["”]?$/.test(t)) || list[0] || '';
  }

  function pick(variant, run, level) {
    if (Array.isArray(variant)) return (variant.find(item => test(item.when, run)) || variant.at(-1)).text;
    if (variant && typeof variant === 'object') return variant[level] ?? variant.little ?? variant.big;
    return variant ?? '';
  }
  function choicesFor(step, level) { return step.choices.filter(choice => inBand(choice, level)); }
  function visible(step, run, level) { return inBand(step, level) && test(step.when, run); }
  // Steps are checked one at a time, because an earlier answer can open or skip a later step.
  function nextStepIndex(moment, run, level, after = -1) {
    for (let i = after + 1; i < moment.steps.length; i++) if (visible(moment.steps[i], run, level)) return i;
    return -1;
  }

  function newRun() {
    return { v: 1, chapter: 'home-saturday', m: 0, flags: {}, rel: { adult: 0, adult2: 0, sib: 0 },
      props: {}, log: {}, leaves: { safety: 0, manner: 0, heart: 0 }, stars: 0, feeling: null,
      startedAt: new Date().toISOString() };
  }

  function propsAt(run) {
    // Scene props for the moment about to start, built from the chapter so far.
    const props = {};
    for (let i = 0; i <= run.m && i < MOMENTS.length; i++) Object.assign(props, MOMENTS[i].props || {});
    return Object.assign(props, run.props);
  }
  /** Where each person stands at moment m. One adult can play both adult roles:
   *  within a moment the speaking adult ({adult}) wins over {adult2}. */
  function castAt(m, ctx) {
    const ids = { adult: ctx.adultId, adult2: ctx.adult2Id, sib: 'sib' }, spots = {};
    for (let i = 0; i <= m && i < MOMENTS.length; i++) {
      const cast = MOMENTS[i].cast || {};
      for (const role of ['adult2', 'adult', 'sib']) if (cast[role]) spots[ids[role]] = cast[role];
    }
    return spots;
  }

  function applyFx(run, fx) {
    if (!fx) return;
    if (fx.flag) run.flags[fx.flag] = true;
    for (const [who, delta] of Object.entries(fx.rel || {})) run.rel[who] = (run.rel[who] || 0) + delta;
    Object.assign(run.props, fx.prop || {});
  }

  /** Records a choice and returns what the screen should do next.
   *  type: 'feel' (all answers accepted) · 'good' · 'stop' (safety: rewind and choose again) · 'carry' (story continues, maybe repair). */
  function choose(run, step, choice, { repair = false } = {}) {
    const entry = run.log[step.id] ||= { kind: step.kind, first: choice.id, firstGood: !!(choice.good || choice.feel),
      tries: 0, final: null, repaired: false };
    if (choice.feel) {
      entry.final = choice.id; run.feeling = choice.id;
      run.leaves.heart++;
      return { type: 'feel' };
    }
    applyFx(run, choice.fx);
    if (choice.good) {
      entry.final = choice.id;
      if (repair) entry.repaired = true;
      run.leaves[KINDS[step.kind].leaf]++;
      if (entry.firstGood && entry.tries === 0) run.stars++;
      return { type: 'good' };
    }
    entry.tries++;
    if (step.mode === 'rewind') return { type: 'stop' };
    entry.final = choice.id;
    return { type: 'carry', repair: repair ? null : step.repair || null };
  }

  function finish(run, profile) {
    return { at: new Date().toISOString(), chapter: run.chapter, band: band(profile), reads: !!profile.reads,
      log: run.log, leaves: run.leaves, stars: run.stars, rel: run.rel };
  }

  /* ---------- 보호자 기록 ---------- */
  function stepById(id) {
    for (const moment of MOMENTS) for (const step of moment.steps) if (step.id === id) return step;
    return null;
  }
  function findChoice(step, id) {
    if (!step) return null;
    return step.choices.find(choice => choice.id === id) || step.repair?.choices.find(choice => choice.id === id) || null;
  }
  function report(entry, profile) {
    const ctx = cast(profile), lines = [];
    for (const moment of MOMENTS) for (const step of moment.steps) {
      const log = entry.log?.[step.id];
      if (!log) continue;
      const first = findChoice(step, log.first), final = findChoice(step, log.final);
      const label = choice => choice ? fill(choice.text || choice.short, ctx) : '';
      let result;
      if (step.kind === 'feeling') result = `마음을 “${first?.short || ''}”라고 표현했어요.`;
      else if (log.firstGood) result = '처음부터 좋은 선택을 했어요.';
      else if (step.mode === 'rewind') result = `“잠깐 멈춤” 안내를 ${log.tries}번 들은 뒤 안전한 방법을 골랐어요.`;
      else if (log.repaired) result = '실수한 뒤 스스로 바로잡았어요.';
      else if (final?.good) result = '다시 생각해서 좋은 선택을 했어요.';
      else if (step.repairedBy && entry.log[step.repairedBy]?.final
        && findChoice(stepById(step.repairedBy), entry.log[step.repairedBy].final)?.good) result = '실수했지만 다음 장면에서 스스로 사과했어요.';
      else result = '아직 바로잡지 못했어요. 함께 이야기해 보세요.';
      lines.push({ id: step.id, kindId: step.kind, kind: KINDS[step.kind].label, title: step.title, place: moment.place,
        first: label(first), result, good: !!log.firstGood, tip: step.tip });
    }
    return lines;
  }

  function summary(run, profile) {
    const ctx = cast(profile), done = [];
    for (const moment of MOMENTS) for (const step of moment.steps) {
      const log = run.log[step.id];
      const choice = log && findChoice(step, log.final);
      if (choice?.good) done.push({ icon: choice.icon, text: fill(choice.short, ctx), kindId: step.kind, kind: KINDS[step.kind].label });
    }
    return done;
  }

  window.SsukStory = { brief, sentences, MOMENTS, KINDS, OBJECT_LINES, PERSON_LINES, LEAVES, ADULTS, ADULT_ORDER, OLDER_TITLES,
    josa, band, cast, fill, test, pick, choicesFor, nextStepIndex, newRun, propsAt, castAt, choose, finish, report, summary, cleanName };
})();
