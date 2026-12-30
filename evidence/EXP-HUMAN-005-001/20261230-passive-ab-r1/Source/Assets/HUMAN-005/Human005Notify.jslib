mergeInto(LibraryManager.library,{
  Human005Notify:function(channel,json){
    if(window.human005Receive)window.human005Receive(UTF8ToString(channel),UTF8ToString(json));
  }
});
