
document.addEventListener('DOMContentLoaded', () => {

  // Кнопка по которой происходит клик
  let callBackButton = document.getElementById('callback-button');

  // Модальное окно, которое необходимо открыть
  let modal1 = document.getElementById('modal-1');

  // Кнопка "закрыть" внутри модального окна
  let closeButton = modal1.getElementsByClassName('modal__close-button')[0];

  // Тег body для запрета прокрутки
  let tagBody = document.body;

  callBackButton.onclick = function (e) {
    e.preventDefault();
    modal1.classList.add('modal_active');
    tagBody.classList.add('hidden');
  }

  closeButton.onclick = function (e) {
    e.preventDefault();
    modal1.classList.remove('modal_active');
    tagBody.classList.remove('hidden');
  }

  modal1.onmousedown = function (e) {
    let target = e.target;
    let modalContent = modal1.getElementsByClassName('modal__content')[0];
    if (e.target.closest('.' + modalContent.className) === null) {
      this.classList.remove('modal_active');
      tagBody.classList.remove('hidden');
    }
  };

  // Вызов модального окна несколькими кнопками на странице
  let buttonOpenModal1 = document.getElementsByClassName('get-modal_1');

  for (let button of buttonOpenModal1) {
    button.onclick = function (e) {
      e.preventDefault();
      modal1.classList.add('modal_active');
      tagBody.classList.add('hidden');
    }
  }

});
// *****************************************************


$(document).ready(function () {
    $(".slider").slick({
      // показать стрелки
      arrows: true,
      // Показать точки
      dots: false,
      // автоматическая адаптивная высота слайда
      adaptiveHeight: true,
      // количество слайдов
      slidesToShow: 4,
      // количество слайдов, которое будет пролистываться за одно нажатие
      slidesToScroll: 1,
      // скорость
      speed: 1000,
      // тип анимации
      easing: "linear",
      // бесконечность слайдера
      Infinite: true,
      // стартовый слайд
      // initialSlider: 0,
      //автоматическое проигрывание
      autoplay: false,
      // время авто слайдера
      autoplaySpeed: 3000,
      // пауза при наведении
      pauseOnHover: true,
      pauseOnFocus: true,
      pauseOnDotsHover: true,
      // перетаскивание слайдера мышкой ПК
      draggable: true,
      // быстрое нажатие на стрелки приведет к быстрой смене кадров
      waitForAnimate: false,
      // главный слайд становится по центру
      // centerMode:true,
      responsive: [
        {
          breakpoint: 1700,
          settings: {
          slidesToShow:3,
          },
          
        },
        {
          breakpoint: 1440,
          settings: {
          slidesToShow:2,
          },
          
        },
        {
          breakpoint: 880,
          settings: {
          slidesToShow:1,
          },
          
        },
      ],
     
  
    });
  
    $(".slider_2").slick({
     // показать стрелки
     arrows:true,
     // Показать точки
     dots: false,
     // автоматическая адаптивная высота слайда
     adaptiveHeight: true,
     // количество слайдов
     slidesToShow: 4,
     // количество слайдов, которое будет пролистываться за одно нажатие
     slidesToScroll: 1,
     // скорость
     speed: 1000,
     // тип анимации
     easing: "linear",
     // бесконечность слайдера
     Infinite: true,
     // стартовый слайд
     // initialSlider: 0,
     //автоматическое проигрывание
     autoplay: false,
     // время авто слайдера
     autoplaySpeed: 3000,
     // пауза при наведении
     pauseOnHover: true,
     pauseOnFocus: true,
     pauseOnDotsHover: true,
     // перетаскивание слайдера мышкой ПК
     draggable: true,
     // быстрое нажатие на стрелки приведет к быстрой смене кадров
     waitForAnimate: false,
     responsive: [
   
      {
        breakpoint: 1440,
        settings: {
        slidesToShow:3,
        },
        
      },
      {
        breakpoint: 880,
        settings: {
        slidesToShow:2,
        },
        
      },
      {
        breakpoint: 600,
        settings: {
        slidesToShow:1,
        },
        
      },
    ],
     // главный слайд становится по центру
     // centerMode:true,
    })
    $(".slider_3").slick({
      // показать стрелки
      arrows: true,
      // Показать точки
      dots: false,
      // автоматическая адаптивная высота слайда
      adaptiveHeight: true,
      // количество слайдов
      slidesToShow: 4,
      // количество слайдов, которое будет пролистываться за одно нажатие
      slidesToScroll: 1,
      // скорость
      speed: 1000,
      // тип анимации
      easing: "linear",
      // бесконечность слайдера
      Infinite: true,
      // стартовый слайд
      // initialSlider: 0,
      //автоматическое проигрывание
      autoplay: false,
      // время авто слайдера
      autoplaySpeed: 3000,
      // пауза при наведении
      pauseOnHover: true,
      pauseOnFocus: true,
      pauseOnDotsHover: true,
      // перетаскивание слайдера мышкой ПК
      draggable: true,
      // быстрое нажатие на стрелки приведет к быстрой смене кадров
      waitForAnimate: false,
      // главный слайд становится по центру
      // centerMode:true,
     })
  });
  // ******************************************************
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      e.preventDefault();
      var href = this.getAttribute("href");
      var target = href && href.length > 1 ? document.querySelector(href) : null;
      if (!target) return;
      target.scrollIntoView({
        behavior: "smooth",
      });
      if (history.replaceState) history.replaceState(null, "", href);
    });
  });
  // ******************************************************

if (window.Inputmask) {
  let maskTel = new Inputmask("+7 (999) 999-99-99");
  maskTel.mask("[type='tel']");
}