package com.manish.hierarchy

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import kotlin.math.*

internal data class PortraitDraft(val jpeg:ByteArray,val preview:Bitmap)
internal object PortraitCodec {
    private const val MAX_SOURCE=12*1024*1024
    private const val MAX_OUTPUT=1048576
    fun load(resolver:ContentResolver,uri:Uri):PortraitDraft {
        val mime=resolver.getType(uri)
        if(mime!=null&&!mime.startsWith("image/"))throw ApiError("Choose an image file.")
        val bytes=resolver.openInputStream(uri)?.use{input->
            val out=ByteArrayOutputStream();val buf=ByteArray(8192)
            while(true){val n=input.read(buf);if(n<0)break;if(out.size()+n>MAX_SOURCE)throw ApiError("Choose a photo smaller than 12 MB.");out.write(buf,0,n)}
            out.toByteArray()
        }?:throw ApiError("Could not read this image.")
        val bounds=BitmapFactory.Options().apply{inJustDecodeBounds=true};BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds)
        if(bounds.outWidth<=0||bounds.outHeight<=0||bounds.outWidth.toLong()*bounds.outHeight>100_000_000L)throw ApiError("This image is too large or unsupported.")
        var bitmap=if(Build.VERSION.SDK_INT>=28){
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))){decoder,info,_->
                val factor=min(1f,1600f/max(info.size.width,info.size.height))
                decoder.setTargetSize((info.size.width*factor).roundToInt().coerceAtLeast(1),(info.size.height*factor).roundToInt().coerceAtLeast(1))
                decoder.allocator=ImageDecoder.ALLOCATOR_SOFTWARE;decoder.isMutableRequired=false
            }
        }else{
            var sample=1;while(max(bounds.outWidth,bounds.outHeight)/sample>1600)sample*=2
            BitmapFactory.decodeByteArray(bytes,0,bytes.size,BitmapFactory.Options().apply{inSampleSize=sample})?:throw ApiError("Image could not be decoded.")
        }
        // Composite alpha onto a neutral matte, removing private EXIF metadata by re-encoding.
        if(bitmap.hasAlpha()){val flattened=Bitmap.createBitmap(bitmap.width,bitmap.height,Bitmap.Config.ARGB_8888);val c=android.graphics.Canvas(flattened);c.drawColor(android.graphics.Color.rgb(28,26,42));c.drawBitmap(bitmap,0f,0f,null);bitmap.recycle();bitmap=flattened}
        var result:ByteArray?=null
        for(round in 0..2){
            for(q in listOf(94,88,82,75,68)){val out=ByteArrayOutputStream()
                if(bitmap.compress(Bitmap.CompressFormat.JPEG,q,out)&&out.size()<=MAX_OUTPUT){result=out.toByteArray();break}}
            if(result!=null)break
            val next=Bitmap.createScaledBitmap(bitmap,(bitmap.width*.78f).roundToInt().coerceAtLeast(1),(bitmap.height*.78f).roundToInt().coerceAtLeast(1),true)
            if(next!==bitmap)bitmap.recycle();bitmap=next
        }
        val jpg=result?:run{bitmap.recycle();throw ApiError("Could not prepare a portrait under 1 MB. Choose a smaller image.")}
        return PortraitDraft(jpg,bitmap)
    }
}
