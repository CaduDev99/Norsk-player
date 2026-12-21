package com.norsk.player;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.BaseAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import androidx.media3.ui.PlayerView;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final int BG=0xff0d181d, PANEL=0xff15262d, PANEL2=0xff20353c,
        LINE=0xff30434a, TEXT=0xffeeeae0, MUTED=0xffa1b2b0, GOLD=0xffddb576;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final ExecutorService io=Executors.newFixedThreadPool(4);
    private final List<JSONObject> library=new ArrayList<>(), playlists=new ArrayList<>();
    private final List<Entry> visible=new ArrayList<>();
    private final android.util.LruCache<String,Bitmap> images=new android.util.LruCache<String,Bitmap>(24*1024*1024) {
        @Override protected int sizeOf(String key,Bitmap value){return value.getByteCount();}
    };
    private String server="", mode="Tudo", selected=null, search="";
    private TextView status, miniTitle, miniArtist, playButton, heading, miniRune;
    private LinearLayout root, nav, mini, listHeader;
    private HorizontalScrollView navScroll;
    private EditText searchBox;
    private ListView list;
    private MediaController controller;
    private ListenableFuture<MediaController> controllerFuture;
    private AlertDialog videoDialog;
    private PlayerView videoView;
    private final String[] modes={"Tudo","Músicas","Vídeos","Pastas","Artistas","Gêneros","Playlists"};
    private final String[] symbols={"≡","♫","▷","▱","ᛟ","∿","☷"};
    private static final class Entry {
        final String label, detail, key;
        final JSONObject media;
        Entry(String l,String d,String k,JSONObject m){label=l;detail=d;key=k;media=m;}
    }
    private int dp(float v){return Math.round(v*getResources().getDisplayMetrics().density);}
    private GradientDrawable shape(int color,float radius,int stroke){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));
        if(stroke!=0)d.setStroke(dp(1),stroke);return d;
    }
    private TextView text(String s,int size,int color,boolean serif){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);
        if(serif)t.setTypeface(Typeface.create("serif",Typeface.NORMAL));
        t.setGravity(Gravity.CENTER_VERTICAL);return t;
    }
    private TextView button(String s,int size,Runnable action){
        TextView t=text(s,size,GOLD,false);t.setGravity(Gravity.CENTER);
        t.setBackground(shape(PANEL2,10,LINE));t.setOnClickListener(v->action.run());return t;
    }
    private LinearLayout column(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    private LinearLayout row(){LinearLayout l=new LinearLayout(this);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
    private LinearLayout.LayoutParams weight(){return new LinearLayout.LayoutParams(0,-2,1);}
    private void gap(LinearLayout l,int n){l.addView(new View(this),new LinearLayout.LayoutParams(dp(n),dp(n)));}
    private SharedPreferences prefs(){return getSharedPreferences("norsk",MODE_PRIVATE);}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        server=prefs().getString("server","");
        getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);
        buildUI();
        SessionToken token=new SessionToken(this,new ComponentName(this,PlaybackService.class));
        controllerFuture=new MediaController.Builder(this,token).buildAsync();
        controllerFuture.addListener(()->{
            if(isDestroyed())return;
            try{
                controller=controllerFuture.get();
                controller.addListener(new Player.Listener(){
                    @Override public void onEvents(Player p,Player.Events e){updateMini();}
                });
                updateMini();
            }catch(Exception e){toast("Não foi possível iniciar o player.");}
        },command->handler.post(command));
        if(server.isEmpty())handler.post(()->serverDialog());else reload();
    }
    private void buildUI(){
        root=column();root.setBackgroundColor(BG);root.setPadding(dp(16),dp(8),dp(16),dp(8));
        root.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(dp(16)+insets.getSystemWindowInsetLeft(),dp(8)+insets.getSystemWindowInsetTop(),
                dp(16)+insets.getSystemWindowInsetRight(),dp(8)+insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        LinearLayout top=row();
        TextView rune=text("ᛟ",29,GOLD,true);rune.setGravity(Gravity.CENTER);rune.setBackground(shape(PANEL2,12,LINE));
        top.addView(rune,dp(43),dp(43));gap(top,10);
        LinearLayout brand=column();TextView name=text("NORSK",20,GOLD,true);name.setLetterSpacing(.18f);
        brand.addView(name);TextView sub=text("P L A Y E R",10,MUTED,false);brand.addView(sub);
        top.addView(brand,weight());
        TextView settings=button("Servidor",13,this::serverDialog);top.addView(settings,dp(78),dp(39));
        root.addView(top);gap(root,13);
        FrameLayout hero=new FrameLayout(this);hero.setBackground(shape(PANEL,15,LINE));hero.setClipToOutline(true);
        hero.addView(new FjordView(this),new FrameLayout.LayoutParams(-1,-1));
        LinearLayout heroText=column();heroText.setPadding(dp(17),dp(12),dp(12),dp(10));
        TextView eyebrow=text("ACERVO PESSOAL",10,GOLD,false);eyebrow.setLetterSpacing(.16f);heroText.addView(eyebrow);
        heroText.addView(text("Salão de mídia",27,TEXT,true));gap(heroText,5);
        status=text("Conecte seu servidor",12,MUTED,false);heroText.addView(status);
        gap(heroText,8);
        TextView shuffle=button("▶  Aleatório",12,this::shuffle);
        shuffle.setTextColor(BG);shuffle.setBackground(shape(GOLD,9,0));heroText.addView(shuffle,dp(110),dp(34));
        hero.addView(heroText,new FrameLayout.LayoutParams(dp(245),-2,Gravity.START|Gravity.CENTER_VERTICAL));
        root.addView(hero,new LinearLayout.LayoutParams(-1,dp(151)));gap(root,12);
        searchBox=new EditText(this);searchBox.setSingleLine(true);searchBox.setTextSize(14);searchBox.setTextColor(TEXT);
        searchBox.setHintTextColor(MUTED);searchBox.setHint("Buscar no acervo");searchBox.setPadding(dp(13),0,dp(13),0);
        searchBox.setBackground(shape(PANEL,10,LINE));root.addView(searchBox,-1,dp(42));gap(root,9);
        navScroll=new HorizontalScrollView(this);navScroll.setHorizontalScrollBarEnabled(false);
        nav= row();navScroll.addView(nav);root.addView(navScroll,-1,dp(42));gap(root,9);
        listHeader=row();heading=text("Todas as mídias",22,TEXT,true);listHeader.addView(heading,weight());
        root.addView(listHeader,-1,dp(38));
        list=new ListView(this);list.setDivider(new android.graphics.drawable.ColorDrawable(LINE));list.setDividerHeight(dp(1));
        list.setAdapter(new LibraryAdapter());root.addView(list,new LinearLayout.LayoutParams(-1,0,1));
        mini=row();mini.setPadding(dp(8),dp(7),dp(8),dp(7));mini.setBackground(shape(PANEL2,14,LINE));
        miniRune=text("ᛟ",24,GOLD,true);miniRune.setGravity(Gravity.CENTER);miniRune.setBackground(shape(PANEL,8,0));
        mini.addView(miniRune,dp(42),dp(42));gap(mini,9);
        LinearLayout now=column();miniTitle=text("Nada tocando",14,TEXT,false);miniTitle.setSingleLine(true);
        miniArtist=text("Norsk Player",11,MUTED,false);miniArtist.setSingleLine(true);now.addView(miniTitle);now.addView(miniArtist);
        mini.addView(now,weight());TextView prev=button("‹",25,()->{if(controller!=null)controller.seekToPreviousMediaItem();});
        mini.addView(prev,dp(35),dp(39));gap(mini,5);
        playButton=button("▶",17,this::toggle);playButton.setBackground(shape(GOLD,20,0));playButton.setTextColor(BG);
        mini.addView(playButton,dp(39),dp(39));gap(mini,5);
        TextView next=button("›",25,()->{if(controller!=null)controller.seekToNextMediaItem();});mini.addView(next,dp(35),dp(39));
        mini.setOnClickListener(v->openPlayer());gap(root,8);root.addView(mini,-1,dp(61));
        searchBox.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int start,int count,int after){}
            public void onTextChanged(CharSequence s,int start,int before,int count){
                search=s.toString().trim().toLowerCase(Locale.ROOT);render();
            }
            public void afterTextChanged(Editable e){}
        });
        list.setOnItemClickListener((p,v,pos,id)->{
            Entry e=visible.get(pos);
            if(e.media==null){selected=e.key;searchBox.setText("");render();return;}
            play(e.media,false);
        });
        list.setOnItemLongClickListener((p,v,pos,id)->{
            Entry e=visible.get(pos);if(e.media!=null){addToPlaylist(e.media);return true;}return false;
        });
        render();
    }
    private void render(){
        if(nav==null||list==null)return;
        nav.removeAllViews();
        for(int i=0;i<modes.length;i++){
            final String m=modes[i];
            TextView b=text(symbols[i]+"  "+m,13,mode.equals(m)?GOLD:MUTED,false);b.setGravity(Gravity.CENTER);
            b.setPadding(dp(12),0,dp(12),0);b.setBackground(shape(mode.equals(m)?PANEL2:PANEL,20,mode.equals(m)?GOLD:LINE));
            b.setOnClickListener(v->{mode=m;selected=null;searchBox.setText("");render();});
            nav.addView(b, -2,dp(34));gap(nav,7);
        }
        listHeader.removeAllViews();listHeader.addView(heading,weight());
        if(selected!=null){
            TextView back=button("← Voltar",12,()->{selected=null;render();});listHeader.addView(back,dp(75),dp(32));
        }else if(mode.equals("Playlists")){
            listHeader.addView(button("+ Nova",12,this::newPlaylist),dp(70),dp(32));
        }
        visible.clear();
        boolean group=selected==null && (mode.equals("Pastas")||mode.equals("Artistas")||mode.equals("Gêneros")||mode.equals("Playlists"));
        JSONObject selectedPlaylist=mode.equals("Playlists")&&selected!=null?findPlaylist(selected):null;
        heading.setText(selectedPlaylist!=null?selectedPlaylist.optString("name"):selected!=null?selected:mode.equals("Tudo")?"Todas as mídias":mode);
        if(group)buildGroups();else{
            for(JSONObject m:library){
                if(mode.equals("Músicas")&&!m.optString("type").equals("music"))continue;
                if(mode.equals("Vídeos")&&!m.optString("type").equals("video"))continue;
                if(selected!=null&&!belongs(m))continue;
                String hay=(m.optString("title")+" "+m.optString("artist")+" "+m.optString("folder")+" "+m.optString("album")).toLowerCase(Locale.ROOT);
                if(!search.isEmpty()&&!hay.contains(search))continue;
                visible.add(new Entry(m.optString("title"),m.optString("artist")+(m.optString("type").equals("video")?" · Vídeo":""),m.optString("id"),m));
            }
            if(mode.equals("Playlists")&&selected!=null){
                JSONObject pl=findPlaylist(selected);if(pl!=null){
                    JSONArray ids=pl.optJSONArray("items");List<Entry> ordered=new ArrayList<>();
                    if(ids!=null)for(int i=0;i<ids.length();i++)for(Entry e:visible)if(e.key.equals(ids.optString(i)))ordered.add(e);
                    visible.clear();visible.addAll(ordered);
                }
            }else Collections.sort(visible,(a,b)->a.label.compareToIgnoreCase(b.label));
        }
        ((BaseAdapter)list.getAdapter()).notifyDataSetChanged();list.setSelection(0);
    }
    private boolean belongs(JSONObject m){
        switch(mode){
            case "Pastas":return (m.optString("type")+" / "+m.optString("folder")).equals(selected);
            case "Artistas":return m.optString("type").equals("music")&&m.optString("artist").equals(selected);
            case "Gêneros":return genres(m).contains(selected);
            case "Playlists":
                JSONObject pl=findPlaylist(selected);return pl!=null&&contains(pl.optJSONArray("items"),m.optString("id"));
            default:return true;
        }
    }
    private List<String> genres(JSONObject m){
        List<String> out=new ArrayList<>();JSONArray a=m.optJSONArray("genres");
        if(a!=null)for(int i=0;i<a.length();i++)out.add(a.optString(i));
        if(out.isEmpty())out.add("Sem gênero");return out;
    }
    private boolean contains(JSONArray a,String s){
        if(a!=null)for(int i=0;i<a.length();i++)if(s.equals(a.optString(i)))return true;return false;
    }
    private JSONObject findPlaylist(String id){
        for(JSONObject p:playlists)if(p.optString("id").equals(id))return p;return null;
    }
    private void buildGroups(){
        Map<String,Integer> map=new LinkedHashMap<>();
        if(mode.equals("Playlists")){
            for(JSONObject p:playlists){
                String n=p.optString("name");if(!n.toLowerCase(Locale.ROOT).contains(search))continue;
                JSONArray ids=p.optJSONArray("items");visible.add(new Entry(n,(ids==null?0:ids.length())+" mídias",p.optString("id"),null));
            }return;
        }
        for(JSONObject m:library){
            if(!mode.equals("Pastas")&&!m.optString("type").equals("music"))continue;
            List<String> keys=new ArrayList<>();
            if(mode.equals("Pastas"))keys.add(m.optString("type")+" / "+m.optString("folder"));
            if(mode.equals("Artistas"))keys.add(m.optString("artist"));
            if(mode.equals("Gêneros"))keys.addAll(genres(m));
            for(String k:keys)if(k.toLowerCase(Locale.ROOT).contains(search))map.put(k,map.getOrDefault(k,0)+1);
        }
        for(Map.Entry<String,Integer> e:map.entrySet())visible.add(new Entry(e.getKey(),e.getValue()+" mídias",e.getKey(),null));
        Collections.sort(visible,(a,b)->a.label.compareToIgnoreCase(b.label));
    }
    private final class LibraryAdapter extends BaseAdapter {
        public int getCount(){return visible.size();}
        public Object getItem(int p){return visible.get(p);}
        public long getItemId(int p){return p;}
        public View getView(int p,View old,ViewGroup parent){
            Entry e=visible.get(p);LinearLayout r=row();r.setPadding(0,dp(5),0,dp(5));r.setMinimumHeight(dp(58));
            TextView mark=text(e.media==null?"ᛟ":e.media.optString("type").equals("video")?"▷":"♫",21,GOLD,true);
            mark.setGravity(Gravity.CENTER);mark.setBackground(shape(PANEL2,9,LINE));
            r.addView(mark,dp(43),dp(43));gap(r,10);
            if(e.media!=null&&!e.media.isNull("art")&&!server.isEmpty())loadArt(mark,server+e.media.optString("art"));
            LinearLayout labels=column();TextView title=text(e.label,14,TEXT,false);title.setSingleLine(true);
            TextView sub=text(e.detail,11,MUTED,false);sub.setSingleLine(true);labels.addView(title);labels.addView(sub);r.addView(labels,weight());
            if(e.media!=null){
                TextView add=button("+",19,()->addToPlaylist(e.media));add.setContentDescription("Adicionar à playlist");
                add.setFocusable(false);r.addView(add,dp(31),dp(33));
            }else r.addView(text("›",23,GOLD,true),dp(20),-2);
            return r;
        }
    }
    private void loadArt(TextView target,String url){
        target.setTag(url);Bitmap cached=images.get(url);
        if(cached!=null){setArt(target,cached);return;}
        io.execute(()->{
            try{
                HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(7000);c.setReadTimeout(10000);
                Bitmap b;try(InputStream in=c.getInputStream()){b=BitmapFactory.decodeStream(in);}finally{c.disconnect();}
                if(b!=null){images.put(url,b);handler.post(()->{if(url.equals(target.getTag()))setArt(target,b);});}
            }catch(Exception ignored){}
        });
    }
    private void setArt(TextView target,Bitmap b){
        android.graphics.drawable.BitmapDrawable d=new android.graphics.drawable.BitmapDrawable(getResources(),b);
        d.setGravity(Gravity.FILL);target.setBackground(d);target.setText("");
    }
    private void serverDialog(){
        EditText input=new EditText(this);input.setSingleLine(true);input.setHint("http://192.168.1.10:4173");
        input.setText(server);input.setSelection(input.length());input.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI);
        LinearLayout box=column();box.setPadding(dp(20),dp(8),dp(20),0);box.addView(input);
        box.addView(text("Use o endereço exibido pelo servidor no PC. Ambos devem estar na mesma rede.",13,MUTED,false));
        new AlertDialog.Builder(this).setTitle("Servidor Norsk").setView(box)
            .setNegativeButton("Cancelar",null).setPositiveButton("Conectar",(d,w)->{
                String s=input.getText().toString().trim().replaceAll("/+$","");
                try{
                    Uri u=Uri.parse(s);if(!("http".equals(u.getScheme())||"https".equals(u.getScheme()))||u.getHost()==null)throw new IllegalArgumentException();
                    server=s;prefs().edit().putString("server",s).apply();reload();
                }catch(Exception e){toast("Informe um endereço HTTP válido.");}
            }).show();
    }
    private Object request(String path,String method,JSONObject body)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(server+path).openConnection();
        c.setConnectTimeout(10000);c.setReadTimeout(60000);c.setRequestMethod(method);
        try{
            if(body!=null){
                c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
                try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            }
            int code=c.getResponseCode();if(code<200||code>=300)throw new Exception("HTTP "+code);
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);}
            String data=out.toString("UTF-8");return data.startsWith("[")?new JSONArray(data):new JSONObject(data);
        }finally{c.disconnect();}
    }
    private void reload(){
        if(server.isEmpty())return;status.setText("Carregando acervo…");
        io.execute(()->{
            try{
                JSONObject lib=(JSONObject)request("/api/library","GET",null);
                JSONArray pl=(JSONArray)request("/api/playlists","GET",null);
                handler.post(()->{
                    library.clear();playlists.clear();JSONArray a=lib.optJSONArray("items");
                    if(a!=null)for(int i=0;i<a.length();i++)if(a.optJSONObject(i)!=null)library.add(a.optJSONObject(i));
                    for(int i=0;i<pl.length();i++)if(pl.optJSONObject(i)!=null)playlists.add(pl.optJSONObject(i));
                    status.setText(library.size()+" mídias disponíveis");render();
                });
            }catch(Exception e){handler.post(()->{status.setText("Servidor indisponível");toast("Confira o endereço e a conexão Wi-Fi.");});}
        });
    }
    private MediaItem mediaItem(JSONObject m){
        String art=m.isNull("art")?"":server+m.optString("art");
        MediaMetadata.Builder meta=new MediaMetadata.Builder().setTitle(m.optString("title")).setArtist(m.optString("artist"));
        if(!art.isEmpty())meta.setArtworkUri(Uri.parse(art));
        return new MediaItem.Builder().setMediaId(m.optString("id"))
            .setUri(server+"/api/media/"+m.optString("id")).setMediaMetadata(meta.build()).build();
    }
    private void play(JSONObject target,boolean random){
        if(controller==null||server.isEmpty()){toast("Conecte o servidor primeiro.");return;}
        List<JSONObject> chosen=new ArrayList<>();
        for(Entry e:visible)if(e.media!=null)chosen.add(e.media);
        if(chosen.isEmpty())return;
        if(random)Collections.shuffle(chosen);
        List<MediaItem> queue=new ArrayList<>();int index=0;
        for(int i=0;i<chosen.size();i++){
            JSONObject m=chosen.get(i);queue.add(mediaItem(m));
            if(target!=null&&m.optString("id").equals(target.optString("id")))index=i;
        }
        controller.setMediaItems(queue,index,0);controller.prepare();controller.play();updateMini();
        if(target!=null&&target.optString("type").equals("video"))openPlayer();
    }
    private void shuffle(){
        if(visible.isEmpty()){toast("Nenhuma mídia nesta seleção.");return;}
        if(visible.get(0).media==null){mode="Tudo";selected=null;searchBox.setText("");render();}
        play(null,true);
    }
    private void toggle(){
        if(controller==null)return;
        if(controller.isPlaying())controller.pause();else if(controller.getMediaItemCount()>0)controller.play();
        updateMini();
    }
    private void updateMini(){
        if(playButton==null||controller==null)return;
        MediaItem m=controller.getCurrentMediaItem();
        if(m==null){miniTitle.setText("Nada tocando");miniArtist.setText("Norsk Player");}
        else {miniTitle.setText(m.mediaMetadata.title);miniArtist.setText(m.mediaMetadata.artist);}
        playButton.setText(controller.isPlaying()?"Ⅱ":"▶");
    }
    private void openPlayer(){
        if(controller==null||controller.getCurrentMediaItem()==null){toast("Escolha uma mídia para reproduzir.");return;}
        if(videoDialog!=null&&videoDialog.isShowing())return;
        LinearLayout box=column();box.setPadding(dp(12),dp(12),dp(12),dp(12));box.setBackgroundColor(BG);
        videoView=new PlayerView(this);videoView.setBackgroundColor(Color.BLACK);videoView.setPlayer(controller);
        videoView.setUseController(true);box.addView(videoView,-1,dp(240));
        MediaItem m=controller.getCurrentMediaItem();TextView title=text(String.valueOf(m.mediaMetadata.title),21,TEXT,true);
        box.addView(title);box.addView(text(String.valueOf(m.mediaMetadata.artist),13,MUTED,false));
        videoDialog=new AlertDialog.Builder(this).setView(box).setPositiveButton("Fechar",null).create();
        videoDialog.setOnDismissListener(d->{if(videoView!=null)videoView.setPlayer(null);videoView=null;});
        videoDialog.show();
    }
    private void newPlaylist(){
        EditText name=new EditText(this);name.setHint("Nome da playlist");
        new AlertDialog.Builder(this).setTitle("Nova playlist").setView(name).setNegativeButton("Cancelar",null)
            .setPositiveButton("Criar",(d,w)->{
                String n=name.getText().toString().trim();if(n.isEmpty())return;
                io.execute(()->{try{
                    JSONObject b=new JSONObject();b.put("name",n);b.put("items",new JSONArray());
                    request("/api/playlists","POST",b);reload();
                }catch(Exception e){handler.post(()->toast("Não foi possível criar a playlist."));}});
            }).show();
    }
    private void addToPlaylist(JSONObject media){
        if(playlists.isEmpty()){newPlaylist();return;}
        String[] names=new String[playlists.size()];boolean[] checked=new boolean[names.length];
        for(int i=0;i<names.length;i++){
            names[i]=playlists.get(i).optString("name");checked[i]=contains(playlists.get(i).optJSONArray("items"),media.optString("id"));
        }
        new AlertDialog.Builder(this).setTitle("Adicionar à playlist")
            .setMultiChoiceItems(names,checked,(d,i,b)->checked[i]=b)
            .setNeutralButton("Nova", (d,w)->newPlaylist()).setNegativeButton("Cancelar",null)
            .setPositiveButton("Salvar",(d,w)->{
                List<JSONObject> snapshot=new ArrayList<>(playlists);
                io.execute(()->{
                    try{
                        for(int i=0;i<snapshot.size();i++){
                            JSONObject p=snapshot.get(i);JSONArray old=p.optJSONArray("items"),next=new JSONArray();
                            String id=media.optString("id");boolean had=contains(old,id);
                            if(had==checked[i])continue;
                            if(old!=null)for(int j=0;j<old.length();j++)if(!old.optString(j).equals(id))next.put(old.optString(j));
                            if(checked[i])next.put(id);
                            JSONObject body=new JSONObject();body.put("items",next);
                            request("/api/playlists/"+p.optString("id"),"PUT",body);
                        }reload();handler.post(()->toast("Playlist atualizada."));
                    }catch(Exception e){handler.post(()->toast("Não foi possível atualizar a playlist."));}
                });
            }).show();
    }
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
    @Override public void onBackPressed(){
        if(selected!=null){selected=null;render();return;}
        if(!mode.equals("Tudo")){mode="Tudo";searchBox.setText("");render();return;}
        super.onBackPressed();
    }
    @Override protected void onStop(){
        if(videoView!=null)videoView.setPlayer(null);
        super.onStop();
    }
    @Override protected void onStart(){
        super.onStart();if(videoView!=null&&controller!=null)videoView.setPlayer(controller);
    }
    @Override protected void onDestroy(){
        if(videoView!=null)videoView.setPlayer(null);
        if(controllerFuture!=null)MediaController.releaseFuture(controllerFuture);
        io.shutdownNow();handler.removeCallbacksAndMessages(null);super.onDestroy();
    }
    private static final class FjordView extends View {
        final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        FjordView(Context c){super(c);}
        private void polygon(Canvas c,int color,float... pts){
            Path path=new Path();path.moveTo(pts[0],pts[1]);
            for(int i=2;i<pts.length;i+=2)path.lineTo(pts[i],pts[i+1]);path.close();p.setColor(color);c.drawPath(path,p);
        }
        @Override protected void onDraw(Canvas canvas){
            super.onDraw(canvas);float w=getWidth(),h=getHeight();canvas.save();canvas.scale(w/400f,h/160f);
            p.setShader(new android.graphics.LinearGradient(0,0,0,160,0xff203e47,0xff172b32,android.graphics.Shader.TileMode.CLAMP));
            canvas.drawRect(0,0,400,160,p);p.setShader(null);
            p.setColor(0xffdbb77c);canvas.drawCircle(322,38,15,p);
            polygon(canvas,0xff42636a,110,117,185,70,210,86,258,35,293,74,326,52,370,86,400,56,400,144,110,144);
            polygon(canvas,0xff9bada6,258,35,238,65,253,55,262,62,269,51,280,64);
            polygon(canvas,0xff29474e,100,130,182,88,205,103,257,53,286,93,320,72,354,101,400,70,400,146,100,146);
            polygon(canvas,0xff172f37,90,139,175,113,203,118,246,96,282,119,331,99,375,114,400,95,400,160,90,160);
            polygon(canvas,0xff213b43,0,138,160,130,260,136,400,126,400,160,0,160);
            p.setColor(0x77ddb576);p.setStrokeWidth(1);
            for(int i=0;i<4;i++)canvas.drawLine(295-i*5,138+i*5,342+i*4,138+i*5,p);
            p.setShader(new android.graphics.LinearGradient(0,0,320,0,0xff15272e,0x0015272e,android.graphics.Shader.TileMode.CLAMP));
            canvas.drawRect(0,0,320,160,p);p.setShader(null);canvas.restore();
        }
    }
}
