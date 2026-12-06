/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Archivo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        ink: '#0F1E3D', // azul-marinho da marca
        paper: '#E9EBEE', // cinza de massa corrida
        brand: '#2457C5', // azul da marca
        sun: '#F5B800', // amarelo da marca
        pos: '#1F7A4D',
        neg: '#B42318',
      },
    },
  },
  plugins: [],
};
