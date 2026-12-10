-- 给生吐司和香葱吐司换上照片（照片文件放在网站的 images 文件夹里）
-- 等网站发布完、照片能打开以后再运行
update products set image_url = 'https://bakeryorder213.netlify.app/images/japanese-milk-bread.jpg'
  where name = '日式生吐司';
update products set image_url = 'https://bakeryorder213.netlify.app/images/scallion-pork-floss-toast.jpg'
  where name = '香葱肉松吐司';

-- 想把名字改成带火腿的，去掉下面两行开头的 -- 再运行
-- update products set name = '香葱火腿肉松吐司', name_en = 'Scallion, Ham & Pork Floss Toast',
--   description = '香葱、火腿丁和肉松的咸香组合。', description_en = 'Savory scallion, diced ham and pork floss.' where name = '香葱肉松吐司';
