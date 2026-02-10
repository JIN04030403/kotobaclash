export type AvatarId =
  | 'daruma_01'
  | 'dokuro_01'
  | 'gaijin_01'
  | 'inu_01'
  | 'kokeshi_01'
  | 'neko_01'
  | 'ninja_01'
  | 'uma_01';

export type Avatar = {
  id: AvatarId;
  label: string;
  // Using `any` here because `require` returns a number for static images in RN
  // and we want this to work seamlessly in both native and web.
  src: any;
};

export const AVATARS: Avatar[] = [
  {
    id: 'daruma_01',
    label: 'Daruma',
    src: require('../assets/avatars/daruma_01.png'),
  },
  {
    id: 'dokuro_01',
    label: 'Dokuro',
    src: require('../assets/avatars/dokuro_01.png'),
  },
  {
    id: 'gaijin_01',
    label: 'Gaijin',
    src: require('../assets/avatars/gaijin_01.png'),
  },
  {
    id: 'inu_01',
    label: 'Inu',
    src: require('../assets/avatars/inu_01.png'),
  },
  {
    id: 'kokeshi_01',
    label: 'Kokeshi',
    src: require('../assets/avatars/kokeshi_01.png'),
  },
  {
    id: 'neko_01',
    label: 'Neko',
    src: require('../assets/avatars/neko_01.png'),
  },
  {
    id: 'ninja_01',
    label: 'Ninja',
    src: require('../assets/avatars/ninja_01.png'),
  },
  {
    id: 'uma_01',
    label: 'Uma',
    src: require('../assets/avatars/uma_01.png'),
  },
];

