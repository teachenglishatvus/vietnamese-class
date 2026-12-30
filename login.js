try{if(!sessionStorage.vnNew){sessionStorage.vnNew=1;fetch(location.href,{cache:'reload'}).then(function(){location.reload()})}}catch(e){location.reload()}
